from __future__ import annotations

import json
from pathlib import Path
import pandas as pd
import pyarrow.parquet as pq
import psycopg

DEFAULT_DB_URL = "postgresql://epidata_user:change_me_local@127.0.0.1:5432/epidata"


def _latest_file(raw_dir: Path, pattern: str) -> Path | None:
    files = sorted(raw_dir.glob(pattern))
    return files[-1] if files else None


def _latest_run_id(conn, source_key: str) -> int | None:
    with conn.cursor() as cur:
        cur.execute(
            "SELECT run_id FROM ingestion_runs WHERE source_key = %s ORDER BY run_id DESC LIMIT 1",
            (source_key,),
        )
        row = cur.fetchone()
        return row[0] if row else None


def load_municipios_and_sidra(conn, raw_dir: Path) -> int:
    mun_file = _latest_file(raw_dir, "ibge_municipios_rj_*.json")
    sidra_file = _latest_file(raw_dir, "ibge_sidra_pop_rj_*.json")
    if not mun_file:
        raise FileNotFoundError("Arquivo ibge_municipios_rj_*.json não encontrado em data/raw.")

    municipios = json.loads(mun_file.read_text(encoding="utf-8"))
    with conn.cursor() as cur:
        for m in municipios:
            c7 = str(m["id"])
            c6 = c7[:6]
            nome = str(m["nome"])
            cur.execute(
                """
                INSERT INTO municipios_rj (codigo_ibge_7, codigo_ibge_6, nome, uf, updated_at)
                VALUES (%s, %s, %s, 'RJ', NOW())
                ON CONFLICT (codigo_ibge_7) DO UPDATE
                SET codigo_ibge_6 = EXCLUDED.codigo_ibge_6,
                    nome = EXCLUDED.nome,
                    updated_at = NOW()
                """,
                (c7, c6, nome),
            )

    if sidra_file:
        sidra_raw = json.loads(sidra_file.read_text(encoding="utf-8"))
        rows = sidra_raw[1:] if len(sidra_raw) > 1 else []
        with conn.cursor() as cur:
            for r in rows:
                c7 = str(r.get("D1C", "")).strip()
                ano = str(r.get("D3N", "")).strip()
                pop_str = str(r.get("V", "")).strip()
                if len(c7) == 7 and pop_str.isdigit():
                    cur.execute(
                        """
                        INSERT INTO populacao_sidra (codigo_ibge_7, ano, populacao, fonte_tabela, extracted_at)
                        VALUES (%s, %s, %s, '6579', NOW())
                        ON CONFLICT (codigo_ibge_7, ano, fonte_tabela) DO UPDATE
                        SET populacao = EXCLUDED.populacao,
                            extracted_at = NOW()
                        """,
                        (c7, ano, int(pop_str)),
                    )
    return len(municipios)


def load_inmet_stations(conn, raw_dir: Path) -> int:
    st_file = _latest_file(raw_dir, "inmet_estacoes_rj_*.json")
    if not st_file:
        return 0
    stations = json.loads(st_file.read_text(encoding="utf-8"))
    with conn.cursor() as cur:
        for s in stations:
            cod = str(s.get("CD_ESTACAO") or "").strip()
            if not cod:
                continue
            cur.execute(
                """
                INSERT INTO estacoes_inmet_rj (
                    codigo_estacao, nome, situacao, latitude, longitude, altitude, updated_at
                ) VALUES (%s, %s, %s, %s, %s, %s, NOW())
                ON CONFLICT (codigo_estacao) DO UPDATE
                SET nome = EXCLUDED.nome,
                    situacao = EXCLUDED.situacao,
                    latitude = EXCLUDED.latitude,
                    longitude = EXCLUDED.longitude,
                    altitude = EXCLUDED.altitude,
                    updated_at = NOW()
                """,
                (
                    cod,
                    s.get("DC_NOME"),
                    s.get("CD_SITUACAO"),
                    s.get("VL_LATITUDE"),
                    s.get("VL_LONGITUDE"),
                    s.get("VL_ALTITUDE"),
                ),
            )
    return len(stations)


def _map_c6_to_c7(conn) -> dict[str, str]:
    with conn.cursor() as cur:
        cur.execute("SELECT codigo_ibge_6, codigo_ibge_7 FROM municipios_rj")
        return {row[0]: row[1] for row in cur.fetchall()}


def _pop_map(conn) -> dict[str, int]:
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT DISTINCT ON (codigo_ibge_7) codigo_ibge_7, populacao
            FROM populacao_sidra
            ORDER BY codigo_ibge_7, ano DESC
            """
        )
        return {row[0]: int(row[1]) for row in cur.fetchall()}


def _upsert_series(conn, records: list[tuple]) -> int:
    if not records:
        return 0
    sql = """
    INSERT INTO series_epidemiologicas (
        codigo_ibge_7, eixo, granularidade, ano, periodo_num,
        casos_brutos, populacao_ref, taxa_100k, run_id
    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    ON CONFLICT (codigo_ibge_7, eixo, granularidade, ano, periodo_num) DO UPDATE
    SET casos_brutos = EXCLUDED.casos_brutos,
        populacao_ref = EXCLUDED.populacao_ref,
        taxa_100k = EXCLUDED.taxa_100k,
        run_id = EXCLUDED.run_id
    """
    with conn.cursor() as cur:
        cur.executemany(sql, records)
    return len(records)


def load_sim_sih_and_sinan(conn, raw_dir: Path) -> int:
    c6_to_c7 = _map_c6_to_c7(conn)
    pop_by_c7 = _pop_map(conn)
    total_upserted = 0

    # 1. SIM (mortalidade) - proxies A08 e A09 separados
    sim_file = _latest_file(raw_dir, "sim_mortalidade_rj_*.parquet")
    if sim_file:
        run_id = _latest_run_id(conn, "sim_mortalidade_rj")
        cols = set(pq.read_schema(sim_file).names)
        mun_col = "CODMUNRES" if "CODMUNRES" in cols else next((c for c in cols if "MUN" in c.upper()), None)
        cid_col = "CAUSABAS" if "CAUSABAS" in cols else next((c for c in cols if "CID" in c.upper() or "CAUSA" in c.upper()), None)
        dtobito_col = "DTOBITO" if "DTOBITO" in cols else None

        if mun_col and cid_col:
            use_cols = [c for c in (mun_col, cid_col, dtobito_col) if c]
            df = pq.read_table(sim_file, columns=use_cols).to_pandas()
            df["mun6"] = df[mun_col].astype(str).str.extract(r"(\d{6})")[0]
            df["cid3"] = df[cid_col].astype(str).str.strip().str[:3].str.upper()

            if dtobito_col:
                dt_str = df[dtobito_col].astype(str).str.zfill(8)
                df["ano"] = pd.to_numeric(dt_str.str[4:8], errors="coerce").fillna(2023).astype(int)
                df["mes"] = pd.to_numeric(dt_str.str[2:4], errors="coerce").fillna(1).astype(int)
            else:
                df["ano"] = 2023
                df["mes"] = 1

            recs = []
            for cid_code, eixo_name in (("A08", "sim_a08"), ("A09", "sim_a09")):
                sub = df[(df["cid3"] == cid_code) & (df["mun6"].isin(c6_to_c7.keys()))]
                grp = sub.groupby(["mun6", "ano", "mes"]).size().reset_index(name="qtd")
                for _, row in grp.iterrows():
                    c7 = c6_to_c7[row["mun6"]]
                    pop = pop_by_c7.get(c7)
                    qtd = int(row["qtd"])
                    taxa = (qtd / pop * 100_000.0) if (pop and pop > 0) else None
                    recs.append((c7, eixo_name, "mes", int(row["ano"]), int(row["mes"]), qtd, pop, taxa, run_id))
            total_upserted += _upsert_series(conn, recs)

    # 2. SIH (internações RD) - proxies A08 e A09 separados
    sih_file = _latest_file(raw_dir, "sih_internacoes_rj_*.parquet")
    if sih_file:
        run_id = _latest_run_id(conn, "sih_internacoes_rj")
        cols = set(pq.read_schema(sih_file).names)
        mun_col = "MUNIC_RES" if "MUNIC_RES" in cols else next((c for c in cols if "MUNIC" in c.upper()), None)
        diag_col = "DIAG_PRINC" if "DIAG_PRINC" in cols else next((c for c in cols if "DIAG" in c.upper()), None)
        ano_col = "ANO_CMPT" if "ANO_CMPT" in cols else None
        mes_col = "MES_CMPT" if "MES_CMPT" in cols else None

        if mun_col and diag_col:
            use_cols = [c for c in (mun_col, diag_col, ano_col, mes_col) if c]
            df = pq.read_table(sih_file, columns=use_cols).to_pandas()
            df["mun6"] = df[mun_col].astype(str).str.extract(r"(\d{6})")[0]
            df["cid3"] = df[diag_col].astype(str).str.strip().str[:3].str.upper()
            df["ano"] = pd.to_numeric(df[ano_col], errors="coerce").fillna(2023).astype(int) if ano_col else 2023
            df["mes"] = pd.to_numeric(df[mes_col], errors="coerce").fillna(1).astype(int) if mes_col else 1

            recs = []
            for cid_code, eixo_name in (("A08", "sih_a08"), ("A09", "sih_a09")):
                sub = df[(df["cid3"] == cid_code) & (df["mun6"].isin(c6_to_c7.keys()))]
                grp = sub.groupby(["mun6", "ano", "mes"]).size().reset_index(name="qtd")
                for _, row in grp.iterrows():
                    c7 = c6_to_c7[row["mun6"]]
                    pop = pop_by_c7.get(c7)
                    qtd = int(row["qtd"])
                    taxa = (qtd / pop * 100_000.0) if (pop and pop > 0) else None
                    recs.append((c7, eixo_name, "mes", int(row["ano"]), int(row["mes"]), qtd, pop, taxa, run_id))
            total_upserted += _upsert_series(conn, recs)

    # 3. SINAN Dengue (se já houver arquivo em data/raw/)
    sinan_file = _latest_file(raw_dir, "sinan_dengue_*.parquet")
    if sinan_file:
        run_id = _latest_run_id(conn, "sinan_dengue_br")
        cols = set(pq.read_schema(sinan_file).names)
        mun_col = "ID_MN_RESI" if "ID_MN_RESI" in cols else next((c for c in cols if "MN_RESI" in c.upper() or "MUNIC" in c.upper()), None)
        se_col = "SEM_NOT" if "SEM_NOT" in cols else next((c for c in cols if "SEM" in c.upper()), None)

        if mun_col:
            use_cols = [c for c in (mun_col, se_col) if c]
            df = pq.read_table(sinan_file, columns=use_cols).to_pandas()
            df["mun6"] = df[mun_col].astype(str).str.extract(r"(\d{6})")[0]
            sub = df[df["mun6"].isin(c6_to_c7.keys())].copy()

            if se_col:
                se_str = sub[se_col].astype(str).str.extract(r"(\d{6})")[0].fillna("202301")
                sub["ano"] = pd.to_numeric(se_str.str[:4], errors="coerce").fillna(2023).astype(int)
                sub["periodo"] = pd.to_numeric(se_str.str[4:6], errors="coerce").fillna(1).astype(int)
                gran = "se"
            else:
                sub["ano"] = 2023
                sub["periodo"] = 1
                gran = "se"

            grp = sub.groupby(["mun6", "ano", "periodo"]).size().reset_index(name="qtd")
            recs = []
            for _, row in grp.iterrows():
                c7 = c6_to_c7[row["mun6"]]
                pop = pop_by_c7.get(c7)
                qtd = int(row["qtd"])
                taxa = (qtd / pop * 100_000.0) if (pop and pop > 0) else None
                recs.append((c7, "dengue_sinan", gran, int(row["ano"]), int(row["periodo"]), qtd, pop, taxa, run_id))
            total_upserted += _upsert_series(conn, recs)

    return total_upserted


def run_warehouse_etl(
    raw_dir: Path = Path("data/raw"),
    db_url: str = DEFAULT_DB_URL,
) -> dict:
    with psycopg.connect(db_url) as conn:
        mun_count = load_municipios_and_sidra(conn, raw_dir)
        st_count = load_inmet_stations(conn, raw_dir)
        series_count = load_sim_sih_and_sinan(conn, raw_dir)
        conn.commit()

    return {
        "municipios_loaded": mun_count,
        "inmet_stations_loaded": st_count,
        "series_records_upserted": series_count,
    }


if __name__ == "__main__":
    print(json.dumps(run_warehouse_etl(), indent=2, ensure_ascii=False))
