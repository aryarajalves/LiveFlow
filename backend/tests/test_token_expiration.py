from datetime import timedelta

from jose import jwt

from app.core.config import Settings, settings
from app.core.security import create_access_token, decode_access_token


def test_create_access_token_without_expiration_when_zero(monkeypatch):
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 0)
    token = create_access_token({"sub": "1", "role": "superadmin"})
    raw_payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert raw_payload["sub"] == "1"
    assert "exp" not in raw_payload
    decoded = decode_access_token(token)
    assert decoded is not None
    assert decoded["sub"] == "1"


def test_create_access_token_without_expiration_when_negative(monkeypatch):
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", -10)
    token = create_access_token({"sub": "2"})
    raw_payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert "exp" not in raw_payload


def test_create_access_token_with_positive_minutes(monkeypatch):
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 60)
    token = create_access_token({"sub": "3"})
    raw_payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert "exp" in raw_payload


def test_create_access_token_with_explicit_expires_delta(monkeypatch):
    monkeypatch.setattr(settings, "ACCESS_TOKEN_EXPIRE_MINUTES", 0)
    token = create_access_token({"sub": "4"}, expires_delta=timedelta(minutes=5))
    raw_payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
    assert "exp" in raw_payload


def test_settings_parse_access_token_expire_minutes():
    assert Settings(ACCESS_TOKEN_EXPIRE_MINUTES="0").ACCESS_TOKEN_EXPIRE_MINUTES == 0
    assert Settings(ACCESS_TOKEN_EXPIRE_MINUTES="").ACCESS_TOKEN_EXPIRE_MINUTES == 0
    assert Settings(ACCESS_TOKEN_EXPIRE_MINUTES="1440").ACCESS_TOKEN_EXPIRE_MINUTES == 1440
