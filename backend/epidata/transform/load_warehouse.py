from __future__ import annotations

import json
import math
import time
from pathlib import Path
import pandas as pd
import pyarrow.dataset as ds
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


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def _extract_geojson_centroids(geojson_path: Path) -> dict[str, tuple[float, float]]:
    data = json.loads(geojson_path.read_text(encoding="utf-8"))
    centroids: dict[str, tuple[float, float]] = {}

    def collect_coords(geom: dict, pts: list[tuple[float, float]]) -> None:
        gtype = geom.get("type")
        coords = geom.get("coordinates")
        if gtype == "Polygon" and coords:
            for ring in coords:
                for pt in ring:
                    if len(pt) >= 2:
                        pts.append((float(pt[1]), float(pt[0])))
        elif gtype == "MultiPolygon" and coords:
            for poly in coords:
                for ring in poly:
                    for pt in ring:
                        if len(pt) >= 2:
                            pts.append((float(pt[1]), float(pt[0])))

    for feat in data.get("features", []):
        props = feat.get("properties") or {}
        cod = str(props.get("codarea") or feat.get("id") or "").strip()
        if len(cod) == 7 and feat.get("geometry"):
            pts: list[tuple[float, float]] = []
            collect_coords(feat["geometry"], pts)
            if pts:
                avg_lat = sum(p[0] for p in pts) / len(pts)
                avg_lon = sum(p[1] for p in pts) / len(pts)
                centroids[cod] = (avg_lat, avg_lon)
    return centroids


def load_municipios_and_sidra(conn, raw_dir: Path) -> int:
    mun_file = _latest_file(raw_dir, "ibge_municipios_rj_*.json")
    sidra_file = _latest_file(raw_dir, "ibge_sidra_pop_rj_*.json")
    malha_file = _latest_file(raw_dir, "ibge_malha_rj_*.geojson")
    if not mun_file:
        raise FileNotFoundError("Arquivo ibge_municipios_rj_*.json não encontrado em data/raw.")

    centroids = _extract_geojson_centroids(malha_file) if malha_file else {}
    municipios = json.loads(mun_file.read_text(encoding="utf-8"))

    with conn.cursor() as cur:
        for m in municipios:
            c7 = str(m["id"])
            c6 = c7[:6]
            nome = str(m["nome"])
            lat, lon = centroids.get(c7, (None, None))
            cur.execute(
                """
                INSERT INTO municipios_rj (codigo_ibge_7, codigo_ibge_6, nome, uf, latitude, longitude, updated_at)
                VALUES (%s, %s, %s, 'RJ', %s, %s, NOW())
                ON CONFLICT (codigo_ibge_7) DO UPDATE
                SET codigo_ibge_6 = EXCLUDED.codigo_ibge_6,
                    nome = EXCLUDED.nome,
                    latitude = COALESCE(EXCLUDED.latitude, municipios_rj.latitude),
                    longitude = COALESCE(EXCLUDED.longitude, municipios_rj.longitude),
                    updated_at = NOW()
                """,
                (c7, c6, nome, lat, lon),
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


def _parse_inmet_csv_fast(csv_path: Path) -> pd.DataFrame | None:
    parts = csv_path.stem.split("_")
    st_code = parts[5] if len(parts) > 5 else "INMET_RJ"

    try:
        df = pd.read_csv(
            csv_path,
            sep=";",
            decimal=",",
            encoding="latin1",
            skiprows=8,
            on_bad_lines="skip",
        )
    except Exception:
        return None

    if df.empty:
        return None

    col_lookup = {str(c).strip().upper(): c for c in df.columns}
    data_col = next((v for k, v in col_lookup.items() if "DATA" in k), None)
    prec_col = next((v for k, v in col_lookup.items() if "PRECIPITA" in k), None)
    temp_col = next((v for k, v in col_lookup.items() if "TEMPERATURA DO AR" in k and "BULBO SECO" in k), None)
    umid_col = next((v for k, v in col_lookup.items() if "UMIDADE RELATIVA DO AR" in k and "MEDIA" not in k), None)

    if not data_col:
        return None

    dt_series = pd.to_datetime(
        df[data_col].astype(str).str.strip().str.replace("/", "-", regex=False),
        errors="coerce",
    )
    valid_dt = dt_series.notna()
    if not valid_dt.any():
        return None

    iso = dt_series[valid_dt].dt.isocalendar()
    out = pd.DataFrame({
        "ano": iso["year"].astype(int),
        "se": iso["week"].astype(int),
        "dia": dt_series[valid_dt].dt.date,
    })

    if prec_col:
        p = pd.to_numeric(df.loc[valid_dt, prec_col], errors="coerce")
        out["prec"] = p.where(p.notna() & (p >= 0) & (p < 5000))
    else:
        out["prec"] = float("nan")

    if temp_col:
        t = pd.to_numeric(df.loc[valid_dt, temp_col], errors="coerce")
        out["temp"] = t.where(t.notna() & (t > -40) & (t < 65))
    else:
        out["temp"] = float("nan")

    if umid_col:
        u = pd.to_numeric(df.loc[valid_dt, umid_col], errors="coerce")
        out["umid"] = u.where(u.notna() & (u >= 0) & (u <= 100))
    else:
        out["umid"] = float("nan")

    grp = out.groupby(["ano", "se"], as_index=False).agg(
        precipitacao_mm=("prec", lambda s: round(float(s.sum(min_count=1)), 2) if s.notna().any() else None),
        temp_media_c=("temp", lambda s: round(float(s.mean()), 2) if s.notna().any() else None),
        umidade_media_pct=("umid", lambda s: round(float(s.mean()), 2) if s.notna().any() else None),
        dias_validos=("dia", "nunique"),
    )
    grp["estacao"] = st_code
    return grp


def load_clima_semanal(conn, raw_dir: Path) -> int:
    csv_files = sorted(raw_dir.glob("inmet_rj_*.CSV"))
    if not csv_files:
        return 0

    with conn.cursor() as cur:
        cur.execute("SELECT codigo_ibge_7, latitude, longitude FROM municipios_rj WHERE latitude IS NOT NULL AND longitude IS NOT NULL")
        mun_coords = [(r[0], float(r[1]), float(r[2])) for r in cur.fetchall()]

        cur.execute("SELECT codigo_estacao, latitude, longitude FROM estacoes_inmet_rj WHERE latitude IS NOT NULL AND longitude IS NOT NULL")
        st_coords = [(r[0], float(r[1]), float(r[2])) for r in cur.fetchall()]

    if not mun_coords:
        return 0

    frames_by_station: dict[str, list[pd.DataFrame]] = {}
    for cf in csv_files:
        g = _parse_inmet_csv_fast(cf)
        if g is not None and not g.empty:
            st_code = str(g["estacao"].iloc[0])
            frames_by_station.setdefault(st_code, []).append(g)

    if not frames_by_station:
        return 0

    station_df_map: dict[str, pd.DataFrame] = {}
    for st_code, flist in frames_by_station.items():
        merged = pd.concat(flist, ignore_index=True).groupby(["ano", "se"], as_index=False).agg(
            precipitacao_mm=("precipitacao_mm", "max"),
            temp_media_c=("temp_media_c", "mean"),
            umidade_media_pct=("umidade_media_pct", "mean"),
            dias_validos=("dias_validos", "max"),
        )
        station_df_map[st_code] = merged

    available_stations = {s[0]: (s[1], s[2]) for s in st_coords if s[0] in station_df_map}
    if not available_stations:
        for st_code in station_df_map:
            available_stations[st_code] = (-22.9068, -43.1729)

    records = []
    for c7, mlat, mlon in mun_coords:
        best_st = None
        best_dist = float("inf")
        for st_code, (slat, slon) in available_stations.items():
            d = _haversine_km(mlat, mlon, slat, slon)
            if d < best_dist:
                best_dist = d
                best_st = st_code
        if not best_st:
            continue

        sdf = station_df_map[best_st]
        for _, row in sdf.iterrows():
            prec = None if pd.isna(row["precipitacao_mm"]) else round(float(row["precipitacao_mm"]), 2)
            temp = None if pd.isna(row["temp_media_c"]) else round(float(row["temp_media_c"]), 2)
            umid = None if pd.isna(row["umidade_media_pct"]) else round(float(row["umidade_media_pct"]), 2)
            records.append(
                (
                    c7,
                    best_st,
                    round(best_dist, 2),
                    int(row["ano"]),
                    int(row["se"]),
                    prec,
                    temp,
                    umid,
                    int(row["dias_validos"]),
                )
            )

    if not records:
        return 0

    sql = """
    INSERT INTO clima_semanal_rj (
        codigo_ibge_7, codigo_estacao, distancia_km, ano, semana_epi,
        precipitacao_mm, temp_media_c, umidade_media_pct, dias_validos
    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
    ON CONFLICT (codigo_ibge_7, ano, semana_epi) DO UPDATE
    SET codigo_estacao = EXCLUDED.codigo_estacao,
        distancia_km = EXCLUDED.distancia_km,
        precipitacao_mm = EXCLUDED.precipitacao_mm,
        temp_media_c = EXCLUDED.temp_media_c,
        umidade_media_pct = EXCLUDED.umidade_media_pct,
        dias_validos = EXCLUDED.dias_validos
    """
    with conn.cursor() as cur:
        cur.executemany(sql, records)
    return len(records)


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

    # 1. SIM (mortalidade) - todos os anos disponíveis
    sim_files = sorted(raw_dir.glob("sim_mortalidade_rj_*.parquet"))
    run_id = _latest_run_id(conn, "sim_mortalidade_rj")
    for sim_file in sim_files:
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

    # 2. SIH (internações RD) - todos os anos disponíveis (2023-2026)
    sih_files = sorted(raw_dir.glob("sih_internacoes_rj_*.parquet"))
    run_id = _latest_run_id(conn, "sih_internacoes_rj")
    for sih_file in sih_files:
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

    # 3. SINAN Dengue (2023 e 2024) usando pyarrow.dataset
    sinan_files = sorted(raw_dir.glob("sinan_dengue_*.parquet"))
    run_id = _latest_run_id(conn, "sinan_dengue_br")
    for sinan_file in sinan_files:
        dataset = ds.dataset(str(sinan_file), format="parquet")
        names = set(dataset.schema.names)
        mun_col = "ID_MN_RESI" if "ID_MN_RESI" in names else next((c for c in names if "MN_RESI" in c.upper() or "MUNIC" in c.upper()), None)
        se_col = "SEM_NOT" if "SEM_NOT" in names else next((c for c in names if "SEM" in c.upper()), None)
        if not mun_col:
            continue

        use_cols = [c for c in (mun_col, se_col) if c]
        table = dataset.to_table(columns=use_cols)
        df = table.to_pandas()
        df["mun6"] = df[mun_col].astype(str).str.extract(r"(\d{6})")[0]
        sub = df[df["mun6"].isin(c6_to_c7.keys())].copy()
        if sub.empty:
            continue

        if se_col:
            se_str = sub[se_col].astype(str).str.extract(r"(\d{6})")[0].fillna("202301")
            sub["ano"] = pd.to_numeric(se_str.str[:4], errors="coerce").fillna(2023).astype(int)
            sub["periodo"] = pd.to_numeric(se_str.str[4:6], errors="coerce").fillna(1).astype(int)
        else:
            sub["ano"] = 2023
            sub["periodo"] = 1

        grp = sub.groupby(["mun6", "ano", "periodo"]).size().reset_index(name="qtd")
        recs = []
        for _, row in grp.iterrows():
            c7 = c6_to_c7[row["mun6"]]
            pop = pop_by_c7.get(c7)
            qtd = int(row["qtd"])
            taxa = (qtd / pop * 100_000.0) if (pop and pop > 0) else None
            recs.append((c7, "dengue_sinan", "se", int(row["ano"]), int(row["periodo"]), qtd, pop, taxa, run_id))
        total_upserted += _upsert_series(conn, recs)

    return total_upserted


def run_warehouse_etl(
    raw_dir: Path = Path("data/raw"),
    db_url: str = DEFAULT_DB_URL,
) -> dict:
    t0 = time.time()
    with psycopg.connect(db_url) as conn:
        mun_count = load_municipios_and_sidra(conn, raw_dir)
        st_count = load_inmet_stations(conn, raw_dir)
        clima_count = load_clima_semanal(conn, raw_dir)
        series_count = load_sim_sih_and_sinan(conn, raw_dir)
        conn.commit()

    return {
        "municipios_loaded": mun_count,
        "inmet_stations_loaded": st_count,
        "clima_weekly_upserted": clima_count,
        "series_records_upserted": series_count,
        "elapsed_seconds": round(time.time() - t0, 2),
    }


if __name__ == "__main__":
    print(json.dumps(run_warehouse_etl(), indent=2, ensure_ascii=False))
