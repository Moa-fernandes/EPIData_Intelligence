import base64
import hashlib
import hmac
import json
import os
import time
from typing import Any, Dict, List, Optional
import bcrypt


SECRET_KEY = os.getenv("EPIDATA_JWT_SECRET", "dev-only-change-in-prod-epidata-2026")
ACCESS_TOKEN_TTL_SECONDS = int(os.getenv("EPIDATA_TOKEN_TTL", "28800"))  # 8h
ADMIN_USERNAME = os.getenv("EPIDATA_ADMIN_USER", "AdminMoa")
ADMIN_MFA_CODE = os.getenv("EPIDATA_ADMIN_MFA", "")  # Opcional: se vazio em dev, não bloqueia; se definido, exige 6 dígitos


def hash_password(plain_password: str) -> str:
    pw_bytes = plain_password.encode("utf-8")
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(pw_bytes, salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


# Hash gerado em tempo de inicialização a partir da senha configurada (ou padrão de desenvolvimento)
_DEFAULT_ADMIN_PASS = os.getenv("EPIDATA_ADMIN_PASSWORD", "Moamoamoa123@")
_USERS_DB: Dict[str, Dict[str, Any]] = {
    ADMIN_USERNAME: {
        "username": ADMIN_USERNAME,
        "password_hash": hash_password(_DEFAULT_ADMIN_PASS),
        "role": "admin",
        "scopes": ["read:data", "export:data", "run:analytics", "audit:view", "admin:manage"],
    },
    "pesquisador": {
        "username": "pesquisador",
        "password_hash": hash_password("FiocruzPesquisa2026#"),
        "role": "researcher",
        "scopes": ["read:data", "export:data", "run:analytics"],
    },
}

_FAILED_ATTEMPTS: Dict[str, List[float]] = {}
MAX_FAILED_ATTEMPTS = 5
WINDOW_SECONDS = 300


def is_rate_limited(client_key: str) -> bool:
    now = time.time()
    attempts = [t for t in _FAILED_ATTEMPTS.get(client_key, []) if now - t < WINDOW_SECONDS]
    _FAILED_ATTEMPTS[client_key] = attempts
    return len(attempts) >= MAX_FAILED_ATTEMPTS


def record_failed_attempt(client_key: str) -> None:
    now = time.time()
    attempts = [t for t in _FAILED_ATTEMPTS.get(client_key, []) if now - t < WINDOW_SECONDS]
    attempts.append(now)
    _FAILED_ATTEMPTS[client_key] = attempts


def clear_failed_attempts(client_key: str) -> None:
    _FAILED_ATTEMPTS.pop(client_key, None)


def authenticate_user(username: str, password: str, mfa_code: Optional[str] = None) -> Optional[Dict[str, Any]]:
    user = _USERS_DB.get(username.strip())
    if not user:
        return None
    if not verify_password(password, user["password_hash"]):
        return None
    if ADMIN_MFA_CODE:
        if not mfa_code or mfa_code.strip() != ADMIN_MFA_CODE:
            return None
    return user


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode((data + padding).encode("ascii"))


def create_access_token(user: Dict[str, Any]) -> str:
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    now = int(time.time())
    payload = {
        "sub": user["username"],
        "role": user["role"],
        "scopes": user["scopes"],
        "iat": now,
        "exp": now + ACCESS_TOKEN_TTL_SECONDS,
    }
    body = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{header}.{body}".encode("ascii")
    sig = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{body}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return None
        header, body, sig = parts
        signing_input = f"{header}.{body}".encode("ascii")
        expected_sig = hmac.new(SECRET_KEY.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        payload = json.loads(_b64url_decode(body).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None
