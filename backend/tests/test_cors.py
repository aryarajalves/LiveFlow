"""
Testes unitários para validar o parser de origens CORS (FRONTEND_URL)
e a restrição real do CORSMiddleware no FastAPI contra origens não autorizadas.
"""
from fastapi.testclient import TestClient

from app.core.config import parse_cors_origins, settings
from app.main import app


def test_parse_cors_origins_url_unica_remove_barra_final():
    """Remove barra final e espaços ao configurar uma única URL de frontend."""
    assert parse_cors_origins("  https://live.aryaraj.shop/  ") == ["https://live.aryaraj.shop"]


def test_parse_cors_origins_multiplas_urls_deduplicadas():
    """Suporta múltiplas URLs separadas por vírgula e remove duplicatas mantendo ordem."""
    raw = "https://live.aryaraj.shop/, http://localhost:7080 , https://live.aryaraj.shop, http://localhost:5173/"
    assert parse_cors_origins(raw) == [
        "https://live.aryaraj.shop",
        "http://localhost:7080",
        "http://localhost:5173",
    ]


def test_parse_cors_origins_vazia_usa_fallback_local():
    """Se FRONTEND_URL estiver vazia, aplica fallback seguro para portas locais de dev."""
    assert parse_cors_origins("") == ["http://localhost:7080", "http://localhost:5173"]
    assert parse_cors_origins("   ,  ") == ["http://localhost:7080", "http://localhost:5173"]


def test_cors_middleware_permite_origem_autorizada_e_bloqueia_estranha():
    """Verifica headers CORS reais para origem autorizada vs origem externa maliciosa."""
    client = TestClient(app)
    allowed_origin = settings.CORS_ORIGINS[0]

    # GET e Preflight OPTIONS com origem autorizada
    res_ok = client.get("/health", headers={"Origin": allowed_origin})
    assert res_ok.status_code == 200
    assert res_ok.headers.get("access-control-allow-origin") == allowed_origin

    preflight_ok = client.options(
        "/health",
        headers={
            "Origin": allowed_origin,
            "Access-Control-Request-Method": "GET",
        },
    )
    assert preflight_ok.status_code == 200
    assert preflight_ok.headers.get("access-control-allow-origin") == allowed_origin

    # GET e Preflight OPTIONS com origem não autorizada
    malicious_origin = "https://site-malicioso.com"
    res_blocked = client.get("/health", headers={"Origin": malicious_origin})
    assert res_blocked.status_code == 200
    assert res_blocked.headers.get("access-control-allow-origin") is None

    preflight_blocked = client.options(
        "/health",
        headers={
            "Origin": malicious_origin,
            "Access-Control-Request-Method": "GET",
        },
    )
    assert preflight_blocked.status_code == 400
    assert preflight_blocked.headers.get("access-control-allow-origin") is None
