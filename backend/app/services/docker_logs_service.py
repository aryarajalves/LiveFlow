"""
Serviço para leitura e monitoramento de logs dos contêineres Docker do projeto.
Utiliza comunicação direta via socket Unix (/var/run/docker.sock) sem necessidade de bibliotecas externas pesadas.
"""
import json
import os
import re
import socket
from datetime import datetime
from typing import Any, Dict, List, Optional
from zoneinfo import ZoneInfo

from app.core.logger import logger

DOCKER_SOCKET_PATH = "/var/run/docker.sock"
BR_TIMEZONE = ZoneInfo("America/Sao_Paulo")

# Contêineres monitorados do projeto (nomes locais padrão; em Docker Swarm são descobertos dinamicamente)
CONTAINER_SERVICES = {
    "backend": "hotwebina-backend",
    "worker": "hotwebina-worker",
    "frontend": "hotwebina-frontend",
}

# 1. Regex para timestamp oficial do Docker no início da linha: 2026-09-29T18:04:29.123456789Z
DOCKER_TS_RE = re.compile(r'^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\s*')
# 2. Regex para Nginx: [29/Sep/2026:17:59:35 +0000]
NGINX_DATE_RE = re.compile(r'\[(\d{2})/([A-Za-z]{3})/(\d{4}):(\d{2}):(\d{2}):(\d{2})\s*([+-]\d{4})?\]')
# 3. Regex para ISO 8601 avulso: 2026-09-29T17:59:35.123456Z ou 2026-09-29T17:59:35Z
ISO_DATE_RE = re.compile(r'(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?)(?:Z|([+-]\d{2}:?\d{2}))?')

MONTH_MAP = {
    "Jan": 1, "Feb": 2, "Mar": 3, "Apr": 4, "May": 5, "Jun": 6,
    "Jul": 7, "Aug": 8, "Sep": 9, "Oct": 10, "Nov": 11, "Dec": 12
}

def format_to_brasilia_time(line: str) -> str:
    """Converte datas/horas encontradas na linha de log para o Horário de Brasília (America/Sao_Paulo)."""
    # 1. Tratar timestamp do Docker no início da linha (ex: 2026-09-29T18:04:29.123456789Z)
    docker_match = DOCKER_TS_RE.match(line)
    if docker_match:
        raw_ts = docker_match.group(1)
        base_ts = raw_ts.split(".")[0] + "+00:00"
        try:
            dt = datetime.fromisoformat(base_ts)
            br_dt = dt.astimezone(BR_TIMEZONE)
            ts_str = f"[{br_dt.strftime('%d/%m/%Y %H:%M:%S')}] "
            line = ts_str + line[docker_match.end():]
        except Exception:
            pass

    # 2. Converter formato Nginx: [29/Sep/2026:17:59:35 +0000]
    def replace_nginx_date(match):
        day, mon_str, year, hour, minute, sec, tz_str = match.groups()
        mon = MONTH_MAP.get(mon_str, 1)
        try:
            # Assume UTC caso seja +0000 ou ausente
            dt = datetime(int(year), mon, int(day), int(hour), int(minute), int(sec), tzinfo=ZoneInfo("UTC"))
            br_dt = dt.astimezone(BR_TIMEZONE)
            return f"[{br_dt.strftime('%d/%m/%Y %H:%M:%S')}]"
        except Exception:
            return match.group(0)

    line = NGINX_DATE_RE.sub(replace_nginx_date, line)

    # 3. Converter formato ISO 8601 se presente
    def replace_iso_date(match):
        iso_str, tz_offset = match.groups()
        try:
            base_iso = iso_str.split(".")[0]
            dt = datetime.fromisoformat(base_iso)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=ZoneInfo("UTC"))
            br_dt = dt.astimezone(BR_TIMEZONE)
            return f"[{br_dt.strftime('%d/%m/%Y %H:%M:%S')}]"
        except Exception:
            return match.group(0)

    line = ISO_DATE_RE.sub(replace_iso_date, line)
    return line

def clean_docker_stream(body: bytes) -> List[str]:
    """Decodifica o formato de multiplexação de stream do Docker (8-byte header por frame)."""
    lines = []
    payload = body

    # Se houver cabeçalhos de chunked transfer-encoding HTTP/1.1, ignora a linha de tamanho inicial
    if b"\r\n" in payload:
        first_line, remainder = payload.split(b"\r\n", 1)
        try:
            int(first_line, 16)
            payload = remainder
        except ValueError:
            pass

    idx = 0
    total_len = len(payload)
    while idx < total_len:
        if idx + 8 > total_len:
            break
        # stream_type: 1 = stdout, 2 = stderr
        stream_type = payload[idx]
        if stream_type not in (1, 2):
            idx += 1
            continue

        size = int.from_bytes(payload[idx+4:idx+8], byteorder="big")
        idx += 8
        if size <= 0 or idx + size > total_len:
            break

        frame_bytes = payload[idx:idx+size]
        idx += size
        text = frame_bytes.decode("utf-8", errors="replace")
        for line in text.splitlines():
            cleaned = line.strip("\r\n")
            if cleaned and cleaned != "0":
                formatted = format_to_brasilia_time(cleaned)
                lines.append(formatted)
    return lines

def _decode_chunked_body(raw_body: bytes) -> bytes:
    """Decodifica corpo HTTP com Transfer-Encoding: chunked."""
    out = bytearray()
    pos = 0
    total = len(raw_body)
    while pos < total:
        line_end = raw_body.find(b"\r\n", pos)
        if line_end == -1:
            break
        size_hex = raw_body[pos:line_end].split(b";", 1)[0].strip()
        try:
            chunk_size = int(size_hex, 16)
        except ValueError:
            return raw_body
        pos = line_end + 2
        if chunk_size == 0:
            break
        out.extend(raw_body[pos:pos + chunk_size])
        pos += chunk_size + 2
    return bytes(out)


def _docker_unix_get(path: str, timeout: float = 5.0) -> tuple[str, bytes]:
    """Executa uma requisição HTTP GET direta no socket Unix do Docker."""
    sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    sock.settimeout(timeout)
    sock.connect(DOCKER_SOCKET_PATH)
    try:
        request = f"GET {path} HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n"
        sock.sendall(request.encode("utf-8"))
        response = b""
        while True:
            chunk = sock.recv(4096)
            if not chunk:
                break
            response += chunk
    finally:
        sock.close()

    header_bytes, _, body_bytes = response.partition(b"\r\n\r\n")
    header_text = header_bytes.decode("utf-8", errors="ignore")
    status_line = header_text.splitlines()[0] if header_text else ""
    if "transfer-encoding: chunked" in header_text.lower():
        body_bytes = _decode_chunked_body(body_bytes)
    return status_line, body_bytes


def select_container_from_list(
    containers: List[Dict[str, Any]],
    service_name: str,
    current_hostname: Optional[str] = None,
) -> str:
    """Seleciona o nome/ID real do container para o serviço (suporta Docker Compose local e Docker Swarm)."""
    default_name = CONTAINER_SERVICES.get(service_name, f"hotwebina-{service_name}")
    if not containers:
        return default_name

    # 1. Nome exato local (ex.: /hotwebina-backend)
    for c in containers:
        names = [str(n).lstrip("/") for n in (c.get("Names") or [])]
        if default_name in names:
            return default_name

    # Descobre o namespace da stack Swarm do próprio container atual (se disponível)
    current_stack = None
    host = (current_hostname or socket.gethostname() or "").strip()
    if host:
        for c in containers:
            cid = str(c.get("Id") or "")
            names = [str(n).lstrip("/") for n in (c.get("Names") or [])]
            labels = c.get("Labels") or {}
            if (cid and cid.startswith(host)) or any(host in n for n in names):
                current_stack = labels.get("com.docker.stack.namespace")
                if current_stack:
                    break

    def _matches_service(c: Dict[str, Any]) -> int:
        labels = c.get("Labels") or {}
        svc_label = str(labels.get("com.docker.swarm.service.name") or "").lower()
        stack_ns = str(labels.get("com.docker.stack.namespace") or "")
        image = str(c.get("Image") or "").lower()
        names = [str(n).lstrip("/").lower() for n in (c.get("Names") or [])]
        state = str(c.get("State") or "").lower()
        running_bonus = 10 if state == "running" else 0

        # Mesma stack Swarm do backend atual + serviço exato (<stack>_backend, <stack>_worker, <stack>_frontend)
        if current_stack and stack_ns == current_stack and svc_label.endswith(f"_{service_name}"):
            return 100 + running_bonus
        # Serviço Swarm terminando com _<service_name> usando imagem do projeto hotwebinar
        if svc_label.endswith(f"_{service_name}") and "hotwebinar" in image:
            return 80 + running_bonus
        # Nome de container contendo _<service_name>. usando imagem hotwebinar
        if "hotwebinar" in image and any(f"_{service_name}." in n or n.endswith(f"-{service_name}") for n in names):
            return 60 + running_bonus
        return 0

    best = max(containers, key=_matches_service, default=None)
    if best and _matches_service(best) > 0:
        names = [str(n).lstrip("/") for n in (best.get("Names") or [])]
        return names[0] if names else str(best.get("Id") or default_name)

    return default_name


def resolve_container_name(service_name: str) -> str:
    """Resolve dinamicamente o container (local ou Swarm) via Docker API, com fallback seguro."""
    default_name = CONTAINER_SERVICES.get(service_name, f"hotwebina-{service_name}")
    try:
        status_line, body = _docker_unix_get("/containers/json?all=1", timeout=3.0)
        if "200" in status_line:
            containers = json.loads(body.decode("utf-8", errors="replace"))
            if isinstance(containers, list):
                return select_container_from_list(containers, service_name)
    except Exception as exc:
        logger.debug(f"Autodescoberta de container para '{service_name}' usou fallback '{default_name}': {exc}")
    return default_name


def fetch_container_logs(
    service_name: str,
    tail: int = 100,
    target_date: str = None,
    start_time: str = None,
    end_time: str = None
) -> Dict[str, Any]:
    """Obtém as linhas de log do contêiner Docker, com suporte opcional a filtro de data e horário de Brasília."""
    default_container = CONTAINER_SERVICES.get(service_name)
    if not default_container:
        return {
            "service": service_name,
            "container": "unknown",
            "available": False,
            "logs": [],
            "error": f"Serviço '{service_name}' inválido. Disponíveis: backend, worker, frontend."
        }

    if not os.path.exists(DOCKER_SOCKET_PATH):
        return {
            "service": service_name,
            "container": default_container,
            "available": False,
            "logs": [f"[{service_name.upper()}] Socket do Docker ({DOCKER_SOCKET_PATH}) não está acessível no container."],
            "error": "Docker socket indisponível."
        }

    container_name = resolve_container_name(service_name)

    try:
        query_params = ["stdout=1", "stderr=1", "timestamps=1"]

        # Se houver filtro de data específica (formato YYYY-MM-DD no Horário de Brasília)
        if target_date:
            try:
                # Valida formato YYYY-MM-DD
                parts = target_date.split("-")
                year, month, day = int(parts[0]), int(parts[1]), int(parts[2])

                sh, sm = 0, 0
                if start_time and ":" in start_time:
                    t_parts = start_time.split(":")
                    sh, sm = int(t_parts[0]), int(t_parts[1])

                eh, em = 23, 59
                if end_time and ":" in end_time:
                    t_parts = end_time.split(":")
                    eh, em = int(t_parts[0]), int(t_parts[1])

                dt_start = datetime(year, month, day, sh, sm, 0, tzinfo=BR_TIMEZONE)
                dt_end = datetime(year, month, day, eh, em, 59, tzinfo=BR_TIMEZONE)

                since_epoch = int(dt_start.timestamp())
                until_epoch = int(dt_end.timestamp())

                query_params.append(f"since={since_epoch}")
                query_params.append(f"until={until_epoch}")
                query_params.append(f"tail={max(tail, 500)}")
            except Exception as parse_err:
                logger.warning(f"Erro ao parsear filtro de data/hora ({target_date}, {start_time}, {end_time}): {parse_err}")
                query_params.append(f"tail={tail}")
        else:
            query_params.append(f"tail={tail}")

        query_str = "&".join(query_params)

        sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        sock.settimeout(5.0)
        sock.connect(DOCKER_SOCKET_PATH)

        request = (
            f"GET /containers/{container_name}/logs?{query_str} HTTP/1.1\r\n"
            f"Host: localhost\r\n"
            f"Connection: close\r\n\r\n"
        )
        sock.sendall(request.encode("utf-8"))

        response = b""
        while True:
            chunk = sock.recv(4096)
            if not chunk:
                break
            response += chunk
        sock.close()

        header_bytes, _, body_bytes = response.partition(b"\r\n\r\n")
        header_text = header_bytes.decode("utf-8", errors="ignore")
        status_line = header_text.splitlines()[0] if header_text else ""

        if "200" not in status_line:
            logger.error(f"Erro ao consultar logs do container {container_name}: {status_line}")
            return {
                "service": service_name,
                "container": container_name,
                "available": False,
                "logs": [f"Erro da API Docker: {status_line}"],
                "error": status_line
            }

        parsed_logs = clean_docker_stream(body_bytes)
        return {
            "service": service_name,
            "container": container_name,
            "available": True,
            "logs": parsed_logs,
            "total_lines": len(parsed_logs),
            "filter": {
                "date": target_date,
                "start_time": start_time,
                "end_time": end_time
            },
            "error": None
        }
    except Exception as e:
        logger.error(f"Falha de conexão com Docker socket para logs de {container_name}: {e}")
        return {
            "service": service_name,
            "container": container_name,
            "available": False,
            "logs": [f"Erro ao obter logs: {str(e)}"],
            "error": str(e)
        }
