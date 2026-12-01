from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from pysus import ftp
from epidata.ingest.inmet_connector import DEFAULT_DB_URL, record_ingestion_run


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def _persist_filebag(
    bag,
    source_key: str,
    endpoint: str,
    period_ref: str,
    raw_dir: Path,
    db_url: str,
) -> list[dict]:
    raw_dir.mkdir(parents=True, exist_ok=True)
    saved = []

    for p in bag.paths:
        src_path = Path(str(p))
        if not src_path.exists():
            continue

        digest = sha256_file(src_path)
        ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
        dest_path = raw_dir / f"{source_key}_{period_ref}_{ts}_{digest[:12]}{src_path.suffix}"

        if not dest_path.exists():
            dest_path.write_bytes(src_path.read_bytes())

        size_bytes = dest_path.stat().st_size
        record_ingestion_run(
            db_url=db_url,
            source_key=source_key,
            endpoint=endpoint,
            period_ref=period_ref,
            raw_file=str(dest_path),
            sha256=digest,
            size_bytes=size_bytes,
            row_count=None,
        )
        saved.append({"file": str(dest_path), "sha256": digest, "size_bytes": size_bytes})

    return saved


def ingest_sim_rj(
    year: int = 2023,
    raw_dir: Path = Path("data/raw"),
    db_url: str = DEFAULT_DB_URL,
) -> dict:
    bag = ftp.sim("RJ", year, download=True)
    saved = _persist_filebag(
        bag=bag,
        source_key="sim_mortalidade_rj",
        endpoint="pysus.ftp.sim(state='RJ')",
        period_ref=str(year),
        raw_dir=raw_dir,
        db_url=db_url,
    )
    return {"source_key": "sim_mortalidade_rj", "year": year, "files": saved}


def ingest_sih_rj(
    year: int = 2023,
    month: int = 1,
    raw_dir: Path = Path("data/raw"),
    db_url: str = DEFAULT_DB_URL,
) -> dict:
    # group='RD' corresponde à AIH Reduzida (internações hospitalares)
    bag = ftp.sih("RJ", year, month, group="RD", download=True)
    period_ref = f"{year}{month:02d}"
    saved = _persist_filebag(
        bag=bag,
        source_key="sih_internacoes_rj",
        endpoint="pysus.ftp.sih(state='RJ', group='RD')",
        period_ref=period_ref,
        raw_dir=raw_dir,
        db_url=db_url,
    )
    return {"source_key": "sih_internacoes_rj", "period": period_ref, "files": saved}


def ingest_sinan_dengue(
    year: int = 2023,
    raw_dir: Path = Path("data/raw"),
    db_url: str = DEFAULT_DB_URL,
) -> dict:
    bag = ftp.sinan("DENG", year, download=True)
    saved = _persist_filebag(
        bag=bag,
        source_key="sinan_dengue_br",
        endpoint="pysus.ftp.sinan(disease='DENG')",
        period_ref=str(year),
        raw_dir=raw_dir,
        db_url=db_url,
    )
    return {"source_key": "sinan_dengue_br", "year": year, "files": saved}


if __name__ == "__main__":
    print("=== 1. SIM RJ 2023 ===")
    print(json.dumps(ingest_sim_rj(2023), indent=2, ensure_ascii=False))
    print("\n=== 2. SIH RJ 2023-01 (RD) ===")
    print(json.dumps(ingest_sih_rj(2023, 1), indent=2, ensure_ascii=False))
