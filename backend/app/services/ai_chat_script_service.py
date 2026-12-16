"""
Serviço de IA (OpenAI Whisper + LLM) para:
1. Transcrever o vídeo do webinar com timestamps exatos (extraindo apenas áudio leve via ffmpeg);
2. Gerar roteiro realista de comentários do chat sincronizados com a minutagem do vídeo.
"""
from contextlib import contextmanager
import ipaddress
import json
import os
import socket
import subprocess
import tempfile
import threading
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

from openai import OpenAI

from app.core.config import settings
from app.core.logger import logger

_active_locks_guard = threading.Lock()
_active_user_locks: set[int] = set()


@contextmanager
def acquire_ai_generation_lock(user_id: int):
    """Impede gerações/transcrições simultâneas para o mesmo usuário (proteção de carteira)."""
    with _active_locks_guard:
        if user_id in _active_user_locks:
            raise RuntimeError("Já existe uma operação de IA em andamento para sua conta. Aguarde a conclusão.")
        _active_user_locks.add(user_id)
    try:
        yield
    finally:
        with _active_locks_guard:
            _active_user_locks.discard(user_id)


def validate_public_video_url(video_url: str) -> str:
    """Valida URL contra SSRF (apenas http/https para endereços públicos)."""
    raw = (video_url or "").strip()
    parsed = urlparse(raw)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("URL de vídeo inválida. Utilize um link http:// ou https:// público.")

    hostname = parsed.hostname.lower()
    if hostname in ("localhost", "127.0.0.1", "0.0.0.0", "::1") or hostname.endswith(".local"):
        raise ValueError("URL interna ou local não permitida por segurança.")

    try:
        addr_infos = socket.getaddrinfo(hostname, None)
    except socket.gaierror as exc:
        raise ValueError(f"Não foi possível resolver o domínio da URL do vídeo: {exc}")

    for info in addr_infos:
        ip_str = info[4][0]
        ip_obj = ipaddress.ip_address(ip_str)
        if (
            ip_obj.is_private
            or ip_obj.is_loopback
            or ip_obj.is_link_local
            or ip_obj.is_reserved
            or ip_obj.is_multicast
        ):
            raise ValueError("Endereço IP privado ou reservado não permitido para extração de áudio.")
    return raw


def _get_openai_client() -> OpenAI:
    api_key = (settings.OPENAI_API_KEY or "").strip()
    if not api_key:
        raise ValueError("OPENAI_API_KEY não configurada no backend/.env.")
    return OpenAI(api_key=api_key)


def _format_mm_ss(seconds: int) -> str:
    s = max(0, int(seconds))
    return f"{s // 60:02d}:{s % 60:02d}"


def transcribe_video_from_url(video_url: str) -> List[Dict[str, Any]]:
    """Extrai áudio leve via ffmpeg (sem shell=True) e transcreve via OpenAI Whisper com timestamps."""
    safe_url = validate_public_video_url(video_url)
    client = _get_openai_client()

    fd, tmp_audio_path = tempfile.mkstemp(suffix=".mp3", prefix="liveflow_audio_")
    os.close(fd)

    try:
        logger.info("[IA Transcrição] Extraindo áudio leve via ffmpeg...")
        cmd = [
            "ffmpeg",
            "-y",
            "-i",
            safe_url,
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-b:a",
            "32k",
            "-f",
            "mp3",
            tmp_audio_path,
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=240, check=False)
        if proc.returncode != 0 or not os.path.exists(tmp_audio_path) or os.path.getsize(tmp_audio_path) == 0:
            err_tail = (proc.stderr or "")[-300:]
            logger.error(f"[IA Transcrição] Falha no ffmpeg: {err_tail}")
            raise ValueError("Não foi possível extrair o áudio desta URL de vídeo.")

        file_mb = os.path.getsize(tmp_audio_path) / (1024 * 1024)
        if file_mb > 24.5:
            raise ValueError(f"Áudio extraído ficou com {file_mb:.1f} MB (acima do limite de 25 MB do Whisper).")

        logger.info(f"[IA Transcrição] Enviando {file_mb:.2f} MB para OpenAI Whisper...")
        with open(tmp_audio_path, "rb") as audio_file:
            transcript_resp = client.audio.transcriptions.create(
                model="whisper-1",
                file=audio_file,
                response_format="verbose_json",
                timestamp_granularities=["segment"],
            )

        raw_segments = getattr(transcript_resp, "segments", None) or []
        segments: List[Dict[str, Any]] = []
        for seg in raw_segments:
            text = (getattr(seg, "text", None) or (seg.get("text") if isinstance(seg, dict) else "") or "").strip()
            if not text:
                continue
            start_val = getattr(seg, "start", None) if not isinstance(seg, dict) else seg.get("start", 0)
            end_val = getattr(seg, "end", None) if not isinstance(seg, dict) else seg.get("end", start_val)
            segments.append({
                "start": max(0, int(round(float(start_val or 0)))),
                "end": max(0, int(round(float(end_val or 0)))),
                "text": text,
            })

        if not segments:
            full_text = (getattr(transcript_resp, "text", "") or "").strip()
            if full_text:
                segments.append({"start": 0, "end": 10, "text": full_text})

        logger.info(f"[IA Transcrição] Concluída com {len(segments)} segmentos.")
        return segments
    finally:
        if os.path.exists(tmp_audio_path):
            try:
                os.remove(tmp_audio_path)
            except OSError:
                pass


def _normalize_script_offsets(
    messages: List[Dict[str, Any]],
    total_duration_seconds: int,
) -> List[Dict[str, Any]]:
    """Garante que os comentários não fiquem amontoados no início ou no mesmo segundo."""
    if not messages:
        return messages

    ordered = sorted(messages, key=lambda x: x["offset"])
    total = len(ordered)

    # Se o vídeo tem >= 60s e a IA concentrou mais de 25% (ou >3 msgs) nos primeiros 15s,
    # mantém no máximo 2 boas-vindas iniciais e distribui o restante ao longo do vídeo.
    early_count = sum(1 for m in ordered if m["offset"] <= 15)
    if total_duration_seconds >= 60 and (early_count > 3 or early_count > max(2, int(total * 0.25))):
        keep_early = min(2, total)
        remaining = total - keep_early
        span_start = 20
        span_end = max(span_start + remaining * 3, total_duration_seconds - 5)
        for idx in range(keep_early, total):
            pos = idx - keep_early
            ratio = (pos + 1) / (remaining + 1)
            new_offset = int(round(span_start + ratio * (span_end - span_start)))
            ordered[idx]["offset"] = new_offset
            ordered[idx]["offsetSeconds"] = new_offset

    # Garante que nenhuma mensagem compartilhe exatamente o mesmo segundo
    min_gap = 2 if total_duration_seconds >= total * 2 else 1
    last_offset = -min_gap
    for idx, msg in enumerate(ordered):
        cur = max(0, int(msg["offset"]))
        if cur <= last_offset:
            cur = last_offset + min_gap
        if total_duration_seconds > 0 and cur > total_duration_seconds and last_offset < total_duration_seconds:
            cur = min(total_duration_seconds, last_offset + 1)
        msg["offset"] = cur
        msg["offsetSeconds"] = cur
        msg["id"] = f"ai-sc-{idx + 1}-{cur}"
        last_offset = cur

    return ordered


def _request_chat_messages_batch(
    client: Any,
    model_name: str,
    system_prompt: str,
    user_prompt: str,
    start_idx: int = 0,
) -> List[Dict[str, Any]]:
    """Executa uma chamada ao modelo OpenAI e converte os itens retornados."""
    completion = client.chat.completions.create(
        model=model_name,
        response_format={"type": "json_object"},
        max_tokens=8000,
        temperature=0.8,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    )

    raw_content = completion.choices[0].message.content or "{}"
    parsed = json.loads(raw_content)
    raw_items = parsed.get("messages") if isinstance(parsed, dict) else []
    if not isinstance(raw_items, list):
        raise ValueError("A resposta da IA não retornou uma lista válida de mensagens.")

    batch: List[Dict[str, Any]] = []
    for offset_idx, item in enumerate(raw_items):
        if not isinstance(item, dict):
            continue
        text = str(item.get("text") or "").strip()
        author = str(item.get("author") or "Participante").strip()[:100]
        if not text:
            continue
        offset_sec = max(0, int(item.get("offset_seconds") or 0))
        country_val = str(item.get("country") or "").strip()[:60]
        language_val = str(item.get("language") or "").strip()[:60]
        entry: Dict[str, Any] = {
            "id": f"ai-sc-{start_idx + offset_idx + 1}-{offset_sec}",
            "offset": offset_sec,
            "offsetSeconds": offset_sec,
            "author": author,
            "text": text[:500],
            "isModerator": bool(item.get("is_moderator", False)),
        }
        if country_val:
            entry["country"] = country_val
        if language_val:
            entry["language"] = language_val
        batch.append(entry)
    return batch


def _build_gender_instruction(female_percentage: int, target_count: int) -> str:
    """Gera instrução de proporção de gênero dos participantes para o prompt."""
    pct = max(0, min(100, int(female_percentage)))
    if pct == 100:
        return (
            "100% dos participantes comuns devem ser MULHERES "
            "(use exclusivamente nomes femininos brasileiros e concordância feminina nos textos, exceto mensagens do Suporte/Moderador)."
        )
    if pct == 0:
        return (
            "100% dos participantes comuns devem ser HOMENS "
            "(use exclusivamente nomes masculinos brasileiros e concordância masculina nos textos, exceto mensagens do Suporte/Moderador)."
        )
    female_target = round(target_count * pct / 100)
    male_target = max(0, target_count - female_target)
    return (
        f"Respeite rigorosamente a proporção de gênero do público: {pct}% de MULHERES "
        f"(cerca de {female_target} mensagens com nomes femininos) e {100 - pct}% de HOMENS "
        f"(cerca de {male_target} mensagens com nomes masculinos)."
    )


def _build_audience_countries_instruction(
    audience_countries: Optional[List[Dict[str, Any]]],
    target_count: int,
) -> str:
    """Gera instrução de origem (países), porcentagens e idiomas dos leads para o prompt da IA."""
    cleaned: List[Dict[str, Any]] = []
    for item in audience_countries or []:
        if not isinstance(item, dict):
            continue
        country = str(item.get("country") or "").strip()[:60]
        language = str(item.get("language") or "Português (BR)").strip()[:60]
        try:
            pct = int(item.get("percentage") or 0)
        except (TypeError, ValueError):
            pct = 0
        if country and pct > 0:
            cleaned.append({"country": country, "percentage": pct, "language": language})

    if not cleaned:
        return ""

    total_pct = sum(c["percentage"] for c in cleaned)
    if total_pct <= 0:
        return ""

    lines: List[str] = []
    for c in cleaned:
        norm_pct = round((c["percentage"] / total_pct) * 100)
        approx_msgs = max(1, round(target_count * (c["percentage"] / total_pct)))
        lines.append(
            f"- {c['country']}: {norm_pct}% (~{approx_msgs} mensagens) — idioma no chat: {c['language']}"
        )

    return (
        "\nDistribuição obrigatória de países e idiomas dos participantes:\n"
        + "\n".join(lines)
        + "\nRegras de país e idioma:\n"
        "- Respeite rigorosamente as porcentagens aproximadas de cada país acima.\n"
        "- Cada participante deve escrever no idioma especificado para o seu país (usando expressões, sotaque escrito, gírias e cultura autênticas daquela região).\n"
        "- Use nomes e sobrenomes naturais compatíveis com cada país (ou de imigrantes/comunidade local quando o idioma for diferente do oficial do país, ex.: brasileiros nos EUA falando Português (BR)).\n"
        "- Quando natural (ex.: boas-vindas ou comentários de localização), cite cidades reais desses países."
    )


def _build_replies_instruction(include_replies: bool, admin_names: str = "") -> str:
    """Gera instrução para respostas diretas (@Nome) separando dúvidas de produto (ADM) de interações sociais (usuário comum)."""
    if not include_replies:
        return ""
    adm_ref = admin_names.strip() if (admin_names or "").strip() else "Equipe de Suporte"
    return (
        "\nRespostas e interações entre participantes (OBRIGATÓRIO incluir cerca de 20% a 30% das mensagens como respostas a comentários anteriores usando '@Nome'):\n"
        f"- DÚVIDAS SOBRE O PRODUTO, OFERTA, PREÇO, GARANTIA, ACESSO, BÔNUS OU SUPORTE: devem ser respondidas por um ADMINISTRADOR/MODERADOR ({adm_ref}) com 'is_moderator': true, mencionando '@NomeDoParticipante' alguns segundos depois da dúvida (ex: +8s a +30s).\n"
        "- COMENTÁRIOS SOCIAIS / SEM RELAÇÃO COM O PRODUTO (ex: agradecimentos, elogios, boas-vindas, relatos pessoais, cidade de onde assiste): devem ser respondidos por OUTRO USUÁRIO COMUM com 'is_moderator': false, mencionando '@NomeDoParticipante' alguns segundos depois, criando conversa orgânica no chat.\n"
        "- Nunca coloque uma resposta antes da mensagem original (o offset_seconds da resposta deve ser sempre maior que o da mensagem respondida)."
    )


def generate_chat_script_from_transcript(
    transcript: List[Dict[str, Any]],
    message_count: int = 30,
    female_percentage: int = 50,
    audience_countries: Optional[List[Dict[str, Any]]] = None,
    include_replies: bool = True,
    presenter_name: str = "",
    admin_names: str = "",
    reference_names: str = "",
    extra_instructions: str = "",
) -> List[Dict[str, Any]]:
    """Usa LLM da OpenAI para gerar roteiro realista de comentários com minutagem baseada na transcrição."""
    if not transcript:
        raise ValueError("Transcrição vazia. Transcreva o vídeo primeiro.")

    target_count = max(5, min(int(message_count or 30), 150))
    client = _get_openai_client()
    total_duration_seconds = max(
        (max(0, int(seg.get("end") or seg.get("start") or 0)) for seg in transcript),
        default=0,
    )
    transcript_lines = [
        f"[{_format_mm_ss(int(seg.get('start', 0)))}] ({int(seg.get('start', 0))}s) {seg.get('text', '').strip()}"
        for seg in transcript[:1200]
        if (seg.get("text") or "").strip()
    ]
    transcript_block = "\n".join(transcript_lines)[:48000]

    names_hint = (
        f"Use preferencialmente estes nomes de participantes como referência (variando entre eles): {reference_names.strip()}."
        if (reference_names or "").strip()
        else (
            "Crie nomes naturais e variados compatíveis com os países configurados."
            if audience_countries
            else "Crie nomes brasileiros naturais e variados (ex: Lucas Andrade, Mariana Silva, Carlos Eduardo, Ana Paula, etc.)."
        )
    )
    extra_hint = f"\nInstruções adicionais do produtor: {extra_instructions.strip()}" if (extra_instructions or "").strip() else ""
    presenter_hint = (
        f"\nNome correto do apresentador que está falando no vídeo: '{presenter_name.strip()}'. "
        f"Sempre que os participantes citarem ou falarem com quem está apresentando, use exatamente '{presenter_name.strip()}' (corrigindo eventuais erros de grafia/fonética da transcrição)."
        if (presenter_name or "").strip()
        else ""
    )
    admin_hint = (
        f"\nAdministradores / Moderadores da call: {admin_names.strip()}. "
        f"Faça com que esses administradores interajam no decorrer da transmissão (dando boas-vindas, respondendo dúvidas dos participantes e reforçando avisos), sempre com 'is_moderator': true."
        if (admin_names or "").strip()
        else ""
    )
    gender_hint = _build_gender_instruction(female_percentage, target_count)
    countries_hint = _build_audience_countries_instruction(audience_countries, target_count)
    replies_hint = _build_replies_instruction(include_replies, admin_names)

    lang_intro = (
        "Você é um especialista em roteiros de chat para webinars perpétuos/simulados multilíngues e internacionais."
        if countries_hint
        else "Você é um especialista em roteiros de chat para webinars perpétuos/simulados em português do Brasil."
    )
    system_prompt = (
        f"{lang_intro}\n"
        "Sua tarefa é ler a transcrição cronológica do vídeo (com timestamps em segundos) e gerar comentários realistas de espectadores e alguns de Suporte/Moderador.\n"
        "Regras obrigatórias:\n"
        "1. O array JSON 'messages' DEVE conter EXATAMENTE a quantidade de mensagens solicitada pelo usuário (nem menos, nem mais).\n"
        "2. Distribua as mensagens ao longo de TODA a duração do vídeo (do início, passando pelo meio até o final), sem concentrar mensagens no segundo 00:00.\n"
        "3. Coloque no máximo 2 mensagens de boas-vindas nos primeiros 15 segundos; todas as demais devem acompanhar os assuntos falados nos minutos seguintes.\n"
        "4. Nunca repita o mesmo offset_seconds em duas mensagens diferentes.\n"
        "5. Sincronize cada mensagem com o segundo exato (offset_seconds) logo após o apresentador falar sobre aquele assunto, pergunta ou comando (ex: 'digita 111').\n"
        "6. Varie os tamanhos, estilos e reações para parecer um chat vivo e autêntico.\n"
        "7. Retorne EXCLUSIVAMENTE um JSON válido no formato: "
        '{"messages": [{"offset_seconds": 15, "author": "Nome", "text": "Mensagem", "is_moderator": false, "country": "Brasil", "language": "Português (BR)"}]}'
    )
    user_prompt = (
        f"Duração total do vídeo: {total_duration_seconds} segundos ({_format_mm_ss(total_duration_seconds)}).\n"
        f"Gere EXATAMENTE {target_count} mensagens bem espaçadas entre 0s e {total_duration_seconds}s.\n"
        f"{gender_hint}{countries_hint}{replies_hint}{presenter_hint}{admin_hint}\n"
        f"{names_hint}{extra_hint}\n\n"
        f"TRANSCRIÇÃO DO VÍDEO:\n{transcript_block}"
    )

    model_name = (settings.OPENAI_CHAT_MODEL or "gpt-4o-mini").strip()
    result = _request_chat_messages_batch(client, model_name, system_prompt, user_prompt, start_idx=0)

    # Completa automaticamente caso o modelo retorne menos itens do que o solicitado
    for _ in range(2):
        missing = target_count - len(result)
        if missing <= 0:
            break
        used_offsets = ", ".join(str(m["offset"]) for m in result[-40:])
        follow_up_prompt = (
            f"Duração total do vídeo: {total_duration_seconds} segundos ({_format_mm_ss(total_duration_seconds)}).\n"
            f"Faltam {missing} mensagens. Gere EXATAMENTE mais {missing} mensagens novas e inéditas, "
            f"bem espaçadas entre 20s e {total_duration_seconds}s, evitando os segundos já usados ({used_offsets}).\n"
            f"{_build_gender_instruction(female_percentage, missing)}{_build_audience_countries_instruction(audience_countries, missing)}{replies_hint}{presenter_hint}{admin_hint}\n"
            f"{names_hint}{extra_hint}\n\n"
            f"TRANSCRIÇÃO DO VÍDEO:\n{transcript_block}"
        )
        extra_batch = _request_chat_messages_batch(
            client, model_name, system_prompt, follow_up_prompt, start_idx=len(result)
        )
        if not extra_batch:
            break
        result.extend(extra_batch)

    if len(result) > target_count:
        result = result[:target_count]

    result = _normalize_script_offsets(result, total_duration_seconds)
    logger.info(f"[IA Roteiro] Geradas {len(result)} mensagens (meta: {target_count}) via {model_name}.")
    return result


def generate_retention_pins_from_transcript(
    transcript: List[Dict[str, Any]],
    max_pins: int = 6,
) -> List[Dict[str, Any]]:
    """Identifica as principais etapas da live a partir da transcrição para criar pinos de retenção."""
    if not transcript:
        raise ValueError("Nenhuma transcrição encontrada para gerar etapas.")

    client = _get_openai_client()
    max_pins = max(2, min(12, int(max_pins or 6)))
    max_end = max(int(s.get("end") or s.get("start") or 0) for s in transcript)

    lines: List[str] = []
    for seg in transcript:
        start_s = max(0, int(seg.get("start") or 0))
        text = str(seg.get("text") or "").strip()
        if text:
            lines.append(f"[{_format_mm_ss(start_s)}] ({start_s}s) {text}")
    transcript_block = "\n".join(lines)[:45000]

    system_prompt = (
        "Você é um estrategista de funis e webinars perpétuos em português do Brasil.\n"
        "Sua tarefa é analisar a transcrição cronológica de um vídeo (com timestamps em segundos) e identificar "
        "os principais marcos/etapas da apresentação para acompanhamento de retenção.\n"
        "Regras obrigatórias:\n"
        f"1. Retorne entre 3 e {max_pins} etapas reais baseadas exclusivamente no conteúdo da transcrição.\n"
        "2. Use nomes curtos e claros em português (ex.: Abertura e Boas-vindas, História e Problema, Conteúdo Principal, Quebra de Objeções, Pitch e Oferta, Encerramento).\n"
        "3. Cada etapa deve ter 'offset_seconds' inteiro correspondente ao início daquele momento na transcrição.\n"
        "4. Nunca repita o mesmo offset_seconds.\n"
        "5. Retorne EXCLUSIVAMENTE um JSON válido no formato: "
        '{"pins": [{"label": "Nome da Etapa", "offset_seconds": 0}]}'
    )
    user_prompt = (
        f"Duração aproximada do vídeo: {max_end} segundos ({_format_mm_ss(max_end)}).\n"
        f"Identifique até {max_pins} etapas principais da live com base na transcrição abaixo:\n\n"
        f"{transcript_block}"
    )

    model_name = (settings.OPENAI_CHAT_MODEL or "gpt-4o-mini").strip()
    completion = client.chat.completions.create(
        model=model_name,
        response_format={"type": "json_object"},
        max_tokens=1500,
        temperature=0.3,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    )

    raw_content = completion.choices[0].message.content or "{}"
    parsed = json.loads(raw_content)
    raw_pins = parsed.get("pins") if isinstance(parsed, dict) else []
    if not isinstance(raw_pins, list):
        raw_pins = []

    seen_offsets: set[int] = set()
    pins: List[Dict[str, Any]] = []
    for item in raw_pins:
        if not isinstance(item, dict):
            continue
        label = str(item.get("label") or "").strip()[:80]
        if not label:
            continue
        try:
            offset = max(0, int(item.get("offset_seconds") or 0))
        except (TypeError, ValueError):
            offset = 0
        if max_end > 0:
            offset = min(offset, max_end)
        if offset in seen_offsets:
            continue
        seen_offsets.add(offset)
        pins.append({"label": label, "offset_seconds": offset})

    pins.sort(key=lambda p: p["offset_seconds"])
    pins = pins[:max_pins]
    for idx, p in enumerate(pins):
        p["id"] = f"ai-pin-{idx + 1}-{p['offset_seconds']}"

    logger.info(f"[IA Pinos] Geradas {len(pins)} etapas de retenção via {model_name}.")
    return pins


def generate_reaction_bursts_from_transcript(
    transcript: List[Dict[str, Any]],
    max_bursts: int = 5,
) -> List[Dict[str, Any]]:
    """Analisa a transcrição e sugere momentos de pico emocional/oferta para disparar chuva de palmas/reações."""
    if not transcript:
        raise ValueError("Nenhuma transcrição encontrada para gerar chuvas de reações.")

    client = _get_openai_client()
    max_bursts = max(1, min(15, int(max_bursts or 5)))
    max_end = max(int(s.get("end") or s.get("start") or 0) for s in transcript)

    lines: List[str] = []
    for seg in transcript:
        start_s = max(0, int(seg.get("start") or 0))
        text = str(seg.get("text") or "").strip()
        if text:
            lines.append(f"[{_format_mm_ss(start_s)}] ({start_s}s) {text}")
    transcript_block = "\n".join(lines)[:45000]

    system_prompt = (
        "Você é um especialista em engajamento de webinars ao vivo em português do Brasil.\n"
        "Analise a transcrição cronológica do vídeo e sugira momentos ideais para disparar uma 'chuva de palmas/reações' "
        "(ex.: grande insight, quebra de objeção, prova social, abertura da oferta/pitch).\n"
        "Regras obrigatórias:\n"
        f"1. Retorne entre 1 e {max_bursts} momentos bem espaçados ao longo do vídeo.\n"
        "2. 'emoji' deve ser exatamente um destes valores: '👏', '🔥', '❤️', '🎉' ou 'mixed'.\n"
        "3. 'intensity' deve ser 'low', 'medium' ou 'high'.\n"
        "4. 'duration_seconds' deve ser um inteiro entre 3 e 10.\n"
        "5. Retorne EXCLUSIVAMENTE um JSON válido no formato: "
        '{"bursts": [{"offset_seconds": 120, "emoji": "👏", "intensity": "high", "duration_seconds": 5, "label": "Momento de impacto"}]}'
    )
    user_prompt = (
        f"Duração aproximada do vídeo: {max_end} segundos ({_format_mm_ss(max_end)}).\n"
        f"Sugira até {max_bursts} momentos para chuva de reações com base na transcrição:\n\n"
        f"{transcript_block}"
    )

    model_name = (settings.OPENAI_CHAT_MODEL or "gpt-4o-mini").strip()
    completion = client.chat.completions.create(
        model=model_name,
        response_format={"type": "json_object"},
        max_tokens=1500,
        temperature=0.4,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    )

    raw_content = completion.choices[0].message.content or "{}"
    parsed = json.loads(raw_content)
    raw_bursts = parsed.get("bursts") if isinstance(parsed, dict) else []
    if not isinstance(raw_bursts, list):
        raw_bursts = []

    allowed_emojis = {"👏", "🔥", "❤️", "🎉", "mixed"}
    allowed_intensities = {"low", "medium", "high"}
    seen_offsets: set[int] = set()
    bursts: List[Dict[str, Any]] = []

    for item in raw_bursts:
        if not isinstance(item, dict):
            continue
        try:
            offset = max(0, int(item.get("offset_seconds") or 0))
        except (TypeError, ValueError):
            offset = 0
        if max_end > 0:
            offset = min(offset, max_end)
        if offset in seen_offsets:
            continue
        seen_offsets.add(offset)

        emoji = str(item.get("emoji") or "👏").strip()
        if emoji not in allowed_emojis:
            emoji = "👏"
        intensity = str(item.get("intensity") or "medium").strip().lower()
        if intensity not in allowed_intensities:
            intensity = "medium"
        try:
            dur = max(3, min(10, int(item.get("duration_seconds") or 5)))
        except (TypeError, ValueError):
            dur = 5
        label = str(item.get("label") or "Chuva de palmas").strip()[:80]
        bursts.append({
            "offset_seconds": offset,
            "emoji": emoji,
            "intensity": intensity,
            "duration_seconds": dur,
            "label": label,
        })

    bursts.sort(key=lambda b: b["offset_seconds"])
    bursts = bursts[:max_bursts]
    for idx, b in enumerate(bursts):
        b["id"] = f"ai-burst-{idx + 1}-{b['offset_seconds']}"

    logger.info(f"[IA Chuva] Sugeridas {len(bursts)} chuvas de reações via {model_name}.")
    return bursts
