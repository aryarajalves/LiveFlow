"""Testes unitários para autodescoberta de contêineres (Local + Docker Swarm) e serviço Worker nos logs."""
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.services.docker_logs_service import CONTAINER_SERVICES, select_container_from_list


def test_container_services_inclui_backend_worker_e_frontend():
    assert "backend" in CONTAINER_SERVICES
    assert "worker" in CONTAINER_SERVICES
    assert "frontend" in CONTAINER_SERVICES


def test_select_container_prioriza_nome_local_quando_presente():
    containers = [
        {"Id": "aaa", "Names": ["/hotwebina-backend"], "Image": "hotwebina-backend", "State": "running", "Labels": {}},
        {"Id": "bbb", "Names": ["/hotwebina-worker"], "Image": "hotwebina-worker", "State": "running", "Labels": {}},
        {"Id": "ccc", "Names": ["/hotwebina-frontend"], "Image": "hotwebina-frontend", "State": "running", "Labels": {}},
    ]
    assert select_container_from_list(containers, "backend") == "hotwebina-backend"
    assert select_container_from_list(containers, "worker") == "hotwebina-worker"
    assert select_container_from_list(containers, "frontend") == "hotwebina-frontend"


def test_select_container_descobre_containers_docker_swarm_da_mesma_stack():
    containers = [
        # Outro projeto rodando na mesma VPS (não deve ser escolhido!)
        {
            "Id": "999other",
            "Names": ["/outroapp_backend.1.xyz"],
            "Image": "outro/app:1.0.0",
            "State": "running",
            "Labels": {
                "com.docker.stack.namespace": "outroapp",
                "com.docker.swarm.service.name": "outroapp_backend",
            },
        },
        # Stack real do LiveFlow no Swarm
        {
            "Id": "111liveback",
            "Names": ["/liveflow_backend.1.aaa"],
            "Image": "aryalvesfernandes/hotwebinar:backend-1.0.3",
            "State": "running",
            "Labels": {
                "com.docker.stack.namespace": "liveflow",
                "com.docker.swarm.service.name": "liveflow_backend",
            },
        },
        {
            "Id": "222livework",
            "Names": ["/liveflow_worker.1.bbb"],
            "Image": "aryalvesfernandes/hotwebinar:backend-1.0.3",
            "State": "running",
            "Labels": {
                "com.docker.stack.namespace": "liveflow",
                "com.docker.swarm.service.name": "liveflow_worker",
            },
        },
        {
            "Id": "333livefront",
            "Names": ["/liveflow_frontend.1.ccc"],
            "Image": "aryalvesfernandes/hotwebinar:frontend-1.0.3",
            "State": "running",
            "Labels": {
                "com.docker.stack.namespace": "liveflow",
                "com.docker.swarm.service.name": "liveflow_frontend",
            },
        },
    ]
    assert select_container_from_list(containers, "backend", current_hostname="111liveback") == "liveflow_backend.1.aaa"
    assert select_container_from_list(containers, "worker", current_hostname="111liveback") == "liveflow_worker.1.bbb"
    assert select_container_from_list(containers, "frontend", current_hostname="111liveback") == "liveflow_frontend.1.ccc"
