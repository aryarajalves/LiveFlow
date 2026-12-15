"""Testes unitários para o logger com data e horário de Brasília (America/Sao_Paulo)."""
import logging
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.logger import (
    BrasiliaFormatter,
    build_brasilia_formatter,
    configure_uvicorn_logging,
)


def test_brasilia_formatter_converte_utc_para_horario_de_brasilia():
    formatter = build_brasilia_formatter()
    # 2026-12-15 17:52:34 UTC -> 15/12/2026 14:52:34 BRT
    utc_dt = datetime(2026, 12, 15, 17, 52, 34, tzinfo=timezone.utc)
    record = logging.LogRecord(
        name="hotwebina",
        level=logging.INFO,
        pathname=__file__,
        lineno=1,
        msg="Servidor iniciado",
        args=(),
        exc_info=None,
    )
    record.created = utc_dt.timestamp()

    formatted = formatter.format(record)
    assert "[15/12/2026 14:52:34 BRT]" in formatted
    assert "[INFO] [hotwebina]: Servidor iniciado" in formatted


def test_configure_uvicorn_logging_aplica_brasilia_formatter():
    access_logger = logging.getLogger("uvicorn.access")
    dummy_handler = logging.StreamHandler()
    access_logger.addHandler(dummy_handler)
    try:
        configure_uvicorn_logging()
        assert isinstance(dummy_handler.formatter, BrasiliaFormatter)
    finally:
        access_logger.removeHandler(dummy_handler)
