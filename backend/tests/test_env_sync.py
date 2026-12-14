"""
Garante que todas as variáveis lidas via os.getenv no código Python
estejam documentadas no backend/.env.example.
"""
import os
import re

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ENV_EXAMPLE_PATH = os.path.join(BACKEND_DIR, ".env.example")


def _extract_env_example_keys(path: str) -> set[str]:
    keys = set()
    with open(path, "r", encoding="utf-8") as f:
        for line in f:
            stripped = line.strip()
            if not stripped or stripped.startswith("#") or "=" not in stripped:
                continue
            key = stripped.split("=", 1)[0].strip()
            if key:
                keys.add(key)
    return keys


def _extract_python_getenv_keys(app_dir: str) -> set[str]:
    pattern = re.compile(r'os\.getenv\(\s*["\']([A-Z0-9_]+)["\']')
    keys = set()
    for root, _, files in os.walk(app_dir):
        for fname in files:
            if not fname.endswith(".py"):
                continue
            fpath = os.path.join(root, fname)
            with open(fpath, "r", encoding="utf-8") as f:
                keys.update(pattern.findall(f.read()))
    return keys


def test_all_python_env_vars_exist_in_env_example():
    assert os.path.exists(ENV_EXAMPLE_PATH), "backend/.env.example não encontrado."
    env_keys = _extract_env_example_keys(ENV_EXAMPLE_PATH)
    code_keys = _extract_python_getenv_keys(os.path.join(BACKEND_DIR, "app"))
    missing = sorted(code_keys - env_keys)
    assert not missing, f"Variáveis faltando em backend/.env.example: {missing}"
