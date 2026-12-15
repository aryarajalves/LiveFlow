"""
Serviço Worker Dedicado do HotWebinar / LiveFlow.

Executa tarefas em background de forma isolada da API principal:
- Agendador periódico de backups automáticos (APScheduler);
- Sincronização automática caso o admin altere a agenda de backups pelo painel;
- Heartbeat em disco para healthcheck do Docker Swarm / Compose.

Uso:
    python -m app.worker
"""
import os
import signal
import tempfile
import threading
import time
from pathlib import Path

from app.core.database import Base, direct_engine
from app.core.logger import logger
from app.models import backup as _backup_model  # noqa: F401
from app.models import infrastructure as _infra_model  # noqa: F401
from app.models import system_audit as _audit_model  # noqa: F401
from app.models import user as _user_model  # noqa: F401
from app.models import webinar as _webinar_model  # noqa: F401
from app.services.scheduler import (
    get_backup_schedule_fingerprint,
    scheduler,
    setup_scheduler,
)

HEARTBEAT_FILE = Path(tempfile.gettempdir()) / "hotwebinar_worker_heartbeat"


def write_heartbeat(heartbeat_path: Path = HEARTBEAT_FILE) -> None:
    """Atualiza timestamp de heartbeat em disco para o healthcheck do container."""
    try:
        heartbeat_path.write_text(str(int(time.time())), encoding="utf-8")
    except Exception as exc:
        logger.warning(f"[WORKER] Não foi possível gravar heartbeat em {heartbeat_path}: {exc}")


def wait_for_database(max_attempts: int = 10, delay_seconds: float = 2.0) -> None:
    """Aguarda a disponibilidade do PostgreSQL antes de iniciar o agendador."""
    for attempt in range(1, max_attempts + 1):
        try:
            Base.metadata.create_all(bind=direct_engine)
            logger.info("[WORKER] Conexão com o banco de dados validada com sucesso.")
            return
        except Exception as exc:
            if attempt == max_attempts:
                logger.error(f"[WORKER] Falha ao conectar ao banco após {max_attempts} tentativas: {exc}")
                raise
            logger.warning(
                f"[WORKER] Banco ainda iniciando (tentativa {attempt}/{max_attempts}). "
                f"Aguardando {delay_seconds}s..."
            )
            time.sleep(delay_seconds)


def sync_backup_schedule_if_changed(last_fingerprint: tuple | None) -> tuple | None:
    """Detecta alterações em BackupSchedule feitas pela API e reconfigura o APScheduler."""
    try:
        current_fingerprint = get_backup_schedule_fingerprint()
        if current_fingerprint != last_fingerprint:
            logger.info(
                f"[WORKER] Alteração detectada na agenda de backups "
                f"({last_fingerprint} -> {current_fingerprint}). Reconfigurando scheduler..."
            )
            setup_scheduler()
            return current_fingerprint
    except Exception as exc:
        logger.error(f"[WORKER] Erro ao sincronizar agenda de backups: {exc}")
    return last_fingerprint


def run_worker(
    stop_event: threading.Event | None = None,
    poll_interval: int | None = None,
    max_cycles: int | None = None,
) -> None:
    """Loop principal do serviço worker dedicado."""
    stop = stop_event or threading.Event()
    interval = max(5, int(poll_interval or os.getenv("WORKER_POLL_INTERVAL_SECONDS", "30")))

    def _handle_shutdown(signum, _frame):
        logger.info(f"[WORKER] Sinal {signum} recebido. Encerrando worker com segurança...")
        stop.set()

    if threading.current_thread() is threading.main_thread():
        signal.signal(signal.SIGTERM, _handle_shutdown)
        signal.signal(signal.SIGINT, _handle_shutdown)

    logger.info(f"[WORKER] Iniciando serviço worker dedicado (poll={interval}s)...")
    wait_for_database()
    setup_scheduler()
    last_fingerprint = get_backup_schedule_fingerprint()
    write_heartbeat()

    cycles = 0
    try:
        while not stop.is_set():
            if max_cycles is not None and cycles >= max_cycles:
                break
            stop.wait(timeout=interval)
            if stop.is_set():
                break
            last_fingerprint = sync_backup_schedule_if_changed(last_fingerprint)
            write_heartbeat()
            cycles += 1
    finally:
        if scheduler.running:
            scheduler.shutdown(wait=False)
            logger.info("[WORKER] BackgroundScheduler finalizado com sucesso.")
        logger.info("[WORKER] Serviço worker encerrado.")


if __name__ == "__main__":
    run_worker()
