import math
from typing import Any, Dict, List, Optional, Tuple
import numpy as np


def _two_sided_t_pvalue(t_stat: float, df: int) -> float:
    """Calcula p-valor bilateral aproximado da distribuição t de Student via função beta incompleta regularizada."""
    if df <= 0:
        return 1.0
    x = float(df) / (float(df) + t_stat * t_stat)
    # Aproximação de Wilson-Hilferty / normal para df grande ou integração numérica simples
    a = 0.5 * df
    b = 0.5

    def _betacf(a_val: float, b_val: float, x_val: float) -> float:
        max_iter = 100
        eps = 3e-7
        qab = a_val + b_val
        qap = a_val + 1.0
        qam = a_val - 1.0
        c = 1.0
        d = 1.0 - qab * x_val / qap
        if abs(d) < 1e-30:
            d = 1e-30
        d = 1.0 / d
        h = d
        for m in range(1, max_iter + 1):
            m2 = 2 * m
            aa = m * (b_val - m) * x_val / ((qam + m2) * (a_val + m2))
            d = 1.0 + aa * d
            if abs(d) < 1e-30:
                d = 1e-30
            c = 1.0 + aa / c
            if abs(c) < 1e-30:
                c = 1e-30
            d = 1.0 / d
            h *= d * c
            aa = -(a_val + m) * (qab + m) * x_val / ((a_val + m2) * (qap + m2))
            d = 1.0 + aa * d
            if abs(d) < 1e-30:
                d = 1e-30
            c = 1.0 + aa / c
            if abs(c) < 1e-30:
                c = 1e-30
            d = 1.0 / d
            delta = d * c
            h *= delta
            if abs(delta - 1.0) < eps:
                break
        return h

    if x <= 0.0:
        reg_inc_beta = 0.0
    elif x >= 1.0:
        reg_inc_beta = 1.0
    else:
        log_beta = math.lgamma(a + b) - math.lgamma(a) - math.lgamma(b)
        front = math.exp(log_beta + a * math.log(x) + b * math.log(1.0 - x)) / a
        if x < (a + 1.0) / (a + b + 2.0):
            reg_inc_beta = front * _betacf(a, b, x)
        else:
            reg_inc_beta = 1.0 - front * _betacf(b, a, 1.0 - x)

    pval = max(0.0, min(1.0, reg_inc_beta))
    return pval


def pearson_with_ci(x: List[Optional[float]], y: List[Optional[float]]) -> Dict[str, Any]:
    """Calcula correlação de Pearson, tamanho amostral pareado n, p-valor e IC95% via z de Fisher."""
    pairs: List[Tuple[float, float]] = []
    for xv, yv in zip(x, y):
        if xv is not None and yv is not None and math.isfinite(float(xv)) and math.isfinite(float(yv)):
            pairs.append((float(xv), float(yv)))

    n = len(pairs)
    if n < 4:
        return {
            "n": n,
            "r": None,
            "p_valor": None,
            "ic95_inferior": None,
            "ic95_superior": None,
            "amostra_reduzida": True,
        }

    arr_x = np.array([p[0] for p in pairs], dtype=float)
    arr_y = np.array([p[1] for p in pairs], dtype=float)
    std_x = float(np.std(arr_x))
    std_y = float(np.std(arr_y))
    if std_x == 0.0 or std_y == 0.0:
        return {
            "n": n,
            "r": None,
            "p_valor": None,
            "ic95_inferior": None,
            "ic95_superior": None,
            "amostra_reduzida": n < 12,
        }

    r_val = float(np.corrcoef(arr_x, arr_y)[0, 1])
    if not math.isfinite(r_val):
        r_val = 0.0

    if abs(r_val) >= 0.999999:
        p_val = 0.0
    else:
        df = n - 2
        t_stat = r_val * math.sqrt(df / max(1e-12, 1.0 - r_val * r_val))
        p_val = _two_sided_t_pvalue(t_stat, df)

    r_clamped = max(-0.999999, min(0.999999, r_val))
    z = math.atanh(r_clamped)
    se = 1.0 / math.sqrt(n - 3)
    z_crit = 1.959963984540054
    lo = math.tanh(z - z_crit * se)
    hi = math.tanh(z + z_crit * se)

    return {
        "n": n,
        "r": round(r_val, 4),
        "p_valor": round(p_val, 6),
        "ic95_inferior": round(float(min(lo, hi)), 4),
        "ic95_superior": round(float(max(lo, hi)), 4),
        "amostra_reduzida": n < 12,
    }


def compute_lag_0_8_inference(
    casos_serie: List[Dict[str, Any]],
    clima_serie: List[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Calcula defasagens 0 a 8 SE com n, p-valor e IC95% de Fisher para chuva e temperatura."""
    clima_map: Dict[Tuple[int, int], Dict[str, Optional[float]]] = {}
    for c in clima_serie:
        key = (int(c["ano"]), int(c["semana_epi"]))
        clima_map[key] = {
            "precip": c.get("precipitacao_mm"),
            "temp": c.get("temp_media_c"),
        }

    ordered = sorted(casos_serie, key=lambda item: (int(item["ano"]), int(item["periodo_num"])))
    resultados: List[Dict[str, Any]] = []

    for lag in range(0, 9):
        y_vals: List[Optional[float]] = []
        p_vals: List[Optional[float]] = []
        t_vals: List[Optional[float]] = []

        for idx, row in enumerate(ordered):
            if idx - lag < 0:
                continue
            ref_row = ordered[idx - lag]
            key = (int(ref_row["ano"]), int(ref_row["periodo_num"]))
            clim = clima_map.get(key)
            if clim is None:
                continue
            y_vals.append(float(row.get("casos_brutos", 0)))
            p_vals.append(clim.get("precip"))
            t_vals.append(clim.get("temp"))

        precip_stats = pearson_with_ci(y_vals, p_vals)
        temp_stats = pearson_with_ci(y_vals, t_vals)
        resultados.append(
            {
                "lag_semanas": lag,
                "n_pareado": max(precip_stats["n"], temp_stats["n"]),
                "amostra_reduzida": precip_stats["amostra_reduzida"] and temp_stats["amostra_reduzida"],
                "precipitacao": precip_stats,
                "temperatura": temp_stats,
            }
        )
    return resultados


def run_sensitivity_and_baseline(series: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Executa teste de sensibilidade (excluindo 2024) e avaliação temporal (time-series split) vs baseline."""
    dengue = [r for r in series if r.get("eixo") == "dengue_sinan"]
    dengue.sort(key=lambda r: (int(r["ano"]), int(r["periodo_num"])))

    y_all = np.array([float(r.get("casos_brutos", 0)) for r in dengue], dtype=float)
    y_no_2024 = np.array([float(r.get("casos_brutos", 0)) for r in dengue if int(r.get("ano", 0)) != 2024], dtype=float)

    mean_all = float(np.mean(y_all)) if len(y_all) else 0.0
    mean_no_2024 = float(np.mean(y_no_2024)) if len(y_no_2024) else 0.0

    split_idx = max(2, int(len(y_all) * 0.7))
    if len(y_all) > split_idx + 1:
        train_mean = float(np.mean(y_all[:split_idx]))
        test_actual = y_all[split_idx:]
        naive_mean_pred = np.full_like(test_actual, train_mean)
        persist_pred = y_all[split_idx - 1 : -1]

        mae_mean = float(np.mean(np.abs(test_actual - naive_mean_pred)))
        mae_persist = float(np.mean(np.abs(test_actual - persist_pred)))
        rmse_persist = float(np.sqrt(np.mean((test_actual - persist_pred) ** 2)))
    else:
        mae_mean = None
        mae_persist = None
        rmse_persist = None

    return {
        "total_observacoes_dengue": int(len(y_all)),
        "media_casos_com_2024": round(mean_all, 2),
        "media_casos_sem_2024": round(mean_no_2024, 2),
        "impacto_pico_2024_pct": round(((mean_all - mean_no_2024) / mean_no_2024) * 100, 1)
        if mean_no_2024 > 0
        else None,
        "validacao_temporal": {
            "split_ratio": "70/30_temporal",
            "baseline_media_mae": round(mae_mean, 2) if mae_mean is not None else None,
            "baseline_persistencia_mae": round(mae_persist, 2) if mae_persist is not None else None,
            "baseline_persistencia_rmse": round(rmse_persist, 2) if rmse_persist is not None else None,
        },
    }


def rank_municipal_triage(municipios_summaries: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Triagem territorial dos municípios do RJ combinando taxa suavizada e recorrência."""
    ranked: List[Dict[str, Any]] = []
    for item in municipios_summaries:
        code = str(item.get("codigo_ibge_7", ""))
        nome = str(item.get("nome", ""))
        pop = float(item.get("populacao") or 0)
        series = item.get("series") or []
        dengue = [r for r in series if r.get("eixo") == "dengue_sinan"]
        casos_total = sum(float(r.get("casos_brutos", 0)) for r in dengue)
        taxa_100k = (casos_total / pop * 100000.0) if pop > 0 else 0.0
        n_periodos_ativos = sum(1 for r in dengue if float(r.get("casos_brutos", 0)) > 0)
        score_triagem = round(0.65 * taxa_100k + 0.35 * n_periodos_ativos, 2)

        ranked.append(
            {
                "codigo_ibge_7": code,
                "nome": nome,
                "populacao": int(pop) if pop else None,
                "casos_dengue_acumulados": int(casos_total),
                "taxa_bruta_100k": round(taxa_100k, 2),
                "semanas_com_casos": int(n_periodos_ativos),
                "score_triagem": score_triagem,
            }
        )

    ranked.sort(key=lambda x: x["score_triagem"], reverse=True)
    for idx, row in enumerate(ranked, start=1):
        row["rank"] = idx
    return ranked
