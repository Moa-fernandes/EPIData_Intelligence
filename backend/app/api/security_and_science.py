import json
from pathlib import Path
from typing import Optional
from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from pydantic import BaseModel, Field

from app.core.security import (
    authenticate_user,
    clear_failed_attempts,
    create_access_token,
    decode_access_token,
    is_rate_limited,
    record_failed_attempt,
)
from epidata.analysis.advanced_analytics import (
    compute_lag_0_8_inference,
    rank_municipal_triage,
    run_sensitivity_and_baseline,
)
from epidata.quality.audit import run_data_quality_audit
from epidata.report.methodological_report import build_methodological_report

router = APIRouter(prefix="/api/v1", tags=["seguranca-e-ciencia"])

DATA_DIR = Path(__file__).resolve().parents[3] / "frontend" / "public" / "data"


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64, pattern=r"^[A-Za-z0-9_.-]+$")
    password: str = Field(..., min_length=6, max_length=128)
    mfa_code: Optional[str] = Field(default=None, max_length=12)


def get_current_user(authorization: Optional[str] = Header(default=None)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Autenticação obrigatória (Bearer token ausente).")
    token = authorization.split(" ", 1)[1].strip()
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(status_code=401, detail="Token inválido ou expirado.")
    return payload


def require_role(allowed_roles: set[str]):
    def _checker(user: dict = Depends(get_current_user)) -> dict:
        if user.get("role") not in allowed_roles:
            raise HTTPException(status_code=403, detail="Acesso negado para o perfil atual (RBAC).")
        return user

    return _checker


def _load_municipio_payload(code: str) -> dict:
    clean = "".join(ch for ch in code if ch.isdigit()) or "3304557"
    target = DATA_DIR / "by_municipio" / f"{clean}.json"
    if not target.exists():
        target = DATA_DIR / "by_municipio" / "3304557.json"
    if not target.exists():
        raise HTTPException(status_code=404, detail="Base do município não encontrada.")
    return json.loads(target.read_text(encoding="utf-8"))


@router.post("/auth/login")
def login(body: LoginRequest, request: Request):
    client_ip = request.client.host if request.client else "unknown"
    rate_key = f"{client_ip}:{body.username}"
    if is_rate_limited(rate_key):
        raise HTTPException(status_code=429, detail="Muitas tentativas inválidas. Aguarde alguns minutos.")

    user = authenticate_user(body.username, body.password, body.mfa_code)
    if not user:
        record_failed_attempt(rate_key)
        raise HTTPException(status_code=401, detail="Usuário, senha ou código MFA inválido.")

    clear_failed_attempts(rate_key)
    token = create_access_token(user)
    return {
        "access_token": token,
        "token_type": "bearer",
        "username": user["username"],
        "role": user["role"],
        "scopes": user["scopes"],
    }


@router.get("/auth/me")
def me(user: dict = Depends(get_current_user)):
    return {"authenticated": True, "user": user}


@router.get("/analytics/full")
def full_analytics(
    municipio: str = Query(default="3304557", pattern=r"^\d{6,7}$"),
    _user: dict = Depends(get_current_user),
):
    payload = _load_municipio_payload(municipio)
    series = payload.get("series") or []
    clima = payload.get("clima_semanal") or []
    dengue = [r for r in series if r.get("eixo") == "dengue_sinan"]

    lags = compute_lag_0_8_inference(dengue, clima)
    sensitivity = run_sensitivity_and_baseline(series)
    audit = run_data_quality_audit(payload)
    report = build_methodological_report(
        municipio_code=municipio,
        summary_payload=payload,
        analytics_payload={"lags_0_8_se": lags, "sensitivity_and_baseline": sensitivity},
        audit_payload=audit,
    )

    return {
        "municipio": municipio,
        "lags_0_8_se": lags,
        "sensitivity_and_baseline": sensitivity,
        "quality_audit": audit,
        "methodological_report": report,
    }


@router.get("/triage/rj")
def triage_rj(
    top_n: int = Query(default=20, ge=1, le=92),
    _user: dict = Depends(require_role({"admin", "researcher"})),
):
    by_dir = DATA_DIR / "by_municipio"
    if not by_dir.exists():
        raise HTTPException(status_code=404, detail="Diretório de municípios não encontrado.")

    summaries = []
    for f in sorted(by_dir.glob("*.json")):
        try:
            summaries.append(json.loads(f.read_text(encoding="utf-8")))
        except Exception:
            continue

    ranking = rank_municipal_triage(summaries)
    return {"total_avaliados": len(ranking), "top_n": top_n, "ranking": ranking[:top_n]}
