"""Testes unitários para o serviço Worker dedicado e controle do scheduler em processo."""
import os
import sys
import threading
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.services.scheduler import is_in_process_scheduler_enabled
from app.worker import (
    run_worker,
    sync_backup_schedule_if_changed,
    write_heartbeat,
)


def test_is_in_process_scheduler_enabled_respeita_env(monkeypatch):
    monkeypatch.delenv("ENABLE_IN_PROCESS_SCHEDULER", raising=False)
    assert is_in_process_scheduler_enabled() is False

    monkeypatch.setenv("ENABLE_IN_PROCESS_SCHEDULER", "true")
    assert is_in_process_scheduler_enabled() is True

    monkeypatch.setenv("ENABLE_IN_PROCESS_SCHEDULER", "false")
    assert is_in_process_scheduler_enabled() is False


def test_write_heartbeat_grava_timestamp(tmp_path: Path):
    hb = tmp_path / "worker_hb"
    write_heartbeat(hb)
    assert hb.exists()
    ts = int(hb.read_text(encoding="utf-8").strip())
    assert ts > 1_700_000_000


def test_sync_backup_schedule_if_changed_reconfigura_apenas_quando_muda():
    with (
        patch("app.worker.get_backup_schedule_fingerprint", return_value=(True, "6h")),
        patch("app.worker.setup_scheduler") as mock_setup,
    ):
        # Sem alteração: não deve chamar setup_scheduler
        res_same = sync_backup_schedule_if_changed((True, "6h"))
        assert res_same == (True, "6h")
        mock_setup.assert_not_called()

        # Com alteração: deve chamar setup_scheduler e retornar o novo fingerprint
        res_changed = sync_backup_schedule_if_changed((True, "1h"))
        assert res_changed == (True, "6h")
        mock_setup.assert_called_once()


def test_run_worker_inicia_e_encerra_graciosamente():
    stop_event = threading.Event()
    stop_event.set()

    with (
        patch("app.worker.wait_for_database") as mock_wait,
        patch("app.worker.setup_scheduler") as mock_setup,
        patch("app.worker.get_backup_schedule_fingerprint", return_value=(True, "6h")),
        patch("app.worker.write_heartbeat") as mock_hb,
        patch("app.worker.scheduler") as mock_scheduler,
    ):
        mock_scheduler.running = True
        run_worker(stop_event=stop_event, poll_interval=5)

        mock_wait.assert_called_once()
        mock_setup.assert_called_once()
        mock_hb.assert_called_once()
        mock_scheduler.shutdown.assert_called_once_with(wait=False)
