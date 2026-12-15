"""Logger centralizado do sistema com fuso horário oficial de Brasília (America/Sao_Paulo)."""
import logging
import sys
from datetime import datetime, timedelta, timezone

try:
    from zoneinfo import ZoneInfo
    BRASILIA_TZ = ZoneInfo("America/Sao_Paulo")
except Exception:
    BRASILIA_TZ = timezone(timedelta(hours=-3))


class BrasiliaFormatter(logging.Formatter):
    """Formata todos os timestamps de log no horário de Brasília (BRT / UTC-3)."""

    def formatTime(self, record, datefmt=None):
        dt = datetime.fromtimestamp(record.created, tz=BRASILIA_TZ)
        if datefmt:
            return dt.strftime(datefmt)
        return dt.strftime("%d/%m/%Y %H:%M:%S BRT")


DEFAULT_LOG_FORMAT = "[%(asctime)s] [%(levelname)s] [%(name)s]: %(message)s"


def build_brasilia_formatter() -> BrasiliaFormatter:
    """Cria instância padronizada do formatter em horário de Brasília."""
    return BrasiliaFormatter(DEFAULT_LOG_FORMAT)


def configure_uvicorn_logging() -> None:
    """Aplica data e horário de Brasília também aos loggers HTTP/erro do Uvicorn."""
    formatter = build_brasilia_formatter()
    for logger_name in ("uvicorn", "uvicorn.error", "uvicorn.access"):
        uv_logger = logging.getLogger(logger_name)
        for handler in uv_logger.handlers:
            handler.setFormatter(formatter)


# Configuração do Logger Padrão do Sistema
logger = logging.getLogger("hotwebina")
logger.setLevel(logging.INFO)

if not logger.handlers:
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(build_brasilia_formatter())
    logger.addHandler(handler)
