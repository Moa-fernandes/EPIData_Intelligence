from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
import psycopg
import requests

INMET_ESTACOES_URL = "https://apitempo.inmet.gov.br/estacoes/T"
DEFAULT_DB_URL = "postgresql://epidata_user:change_me_local@127.0.0.1:5432/epidata"


def sha256_bytes(content: bytes) -> str:
    return hashlib.sha256(content).hexdigest()


def record_ingestion_run(
    db_url: str,
    source_key: str,
    endpoint: str,
    raw_file: str,
    sha256: str,
    size_bytes: int,
    row_count: int | None,
    period_ref: str = "stations_snapshot",
    status: str = "success",
    error_message: str | None = None,
) -> None:
    sql = """
    INSERT INTO ingestion_runs (
        source_key, endpoint, period_ref, raw_file, sha256, size_bytes, row_count, status, error_message
    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    """
    with psycopg.connect(db_url) as conn:
        with conn.cursor() as cur:
            cur.execute(
                sql,
                (
                    source_key,
                    endpoint,
                    period_ref,
                    raw_file,
                    sha256,
                    size_bytes,
                    row_count,
                    status,
                    error_message,
                ),
            )
        conn.commit()


def run_inmet_rj_ingestion(
    raw_dir: Path = Path("data/raw"),
    db_url: str = DEFAULT_DB_URL,
) -> dict:
    raw_dir.mkdir(parents=True, exist_ok=True)
    resp = requests.get(
        INMET_ESTACOES_URL,
        timeout=30,
        headers={"User-Agent": "EPIData-Intelligence/0.1"},
    )
    resp.raise_for_status()
    all_stations = resp.json()
    rj_stations = [s for s in all_stations if s.get("SG_ESTADO") == "RJ"]

    payload_bytes = json.dumps(rj_stations, indent=2, ensure_ascii=False).encode("utf-8")
    digest = sha256_bytes(payload_bytes)
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    filepath = raw_dir / f"inmet_estacoes_rj_{ts}_{digest[:12]}.json"

    if not filepath.exists():
        filepath.write_bytes(payload_bytes)

    record_ingestion_run(
        db_url=db_url,
        source_key="inmet_estacoes_rj",
        endpoint=INMET_ESTACOES_URL,
        raw_file=str(filepath),
        sha256=digest,
        size_bytes=len(payload_bytes),
        row_count=len(rj_stations),
    )

    return {
        "source_key": "inmet_estacoes_rj",
        "total_rj_stations": len(rj_stations),
        "raw_file": str(filepath),
        "sha256": digest,
    }


if __name__ == "__main__":
    print(json.dumps(run_inmet_rj_ingestion(), indent=2, ensure_ascii=False))
