import type { SeriesPoint } from "../services/api";

interface TrendSparklineProps {
  municipioNome: string;
  anoFiltro: string;
  metricMode: "casos" | "taxa" | "bayes";
  series: SeriesPoint[];
}

export function TrendSparkline({ municipioNome, anoFiltro, metricMode, series }: TrendSparklineProps) {
  const weekly = series
    .filter((pt) => pt.eixo === "dengue_sinan" && pt.granularidade === "se")
    .filter((pt) => anoFiltro === "all" || String(pt.ano) === anoFiltro)
    .sort((a, b) => a.ano * 100 + a.periodo_num - (b.ano * 100 + b.periodo_num))
    .slice(-24);

  if (weekly.length < 2) {
    return (
      <div className="trend-box">
        <div className="section-header">
          <div>
            <h3>Trajetória Semanal de Dengue (SINAN) — {municipioNome}</h3>
            <p className="section-desc">Série semanal insuficiente no recorte selecionado para desenhar curva.</p>
          </div>
        </div>
      </div>
    );
  }

  const vals = weekly.map((pt) => {
    if (metricMode === "bayes" && pt.taxa_bayesiana_100k !== null && pt.taxa_bayesiana_100k !== undefined) {
      return pt.taxa_bayesiana_100k;
    }
    if (metricMode === "taxa" && pt.taxa_100k !== null && pt.taxa_100k !== undefined) {
      return pt.taxa_100k;
    }
    return pt.casos_brutos;
  });

  const maxVal = Math.max(...vals, 1);
  const minVal = Math.min(...vals, 0);
  const span = Math.max(maxVal - minVal, 1);

  const width = 680;
  const height = 148;
  const padX = 28;
  const padY = 18;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const points = vals.map((v, idx) => {
    const x = padX + (idx / Math.max(1, vals.length - 1)) * plotW;
    const y = padY + plotH - ((v - minVal) / span) * plotH;
    return { x, y, v, pt: weekly[idx] };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath = `M ${points[0].x.toFixed(1)},${(padY + plotH).toFixed(1)} L ${points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(" L ")} L ${points[points.length - 1].x.toFixed(1)},${(padY + plotH).toFixed(1)} Z`;

  const last = points[points.length - 1];
  const peak = points.reduce((best, cur) => (cur.v > best.v ? cur : best), points[0]);
  const unitLabel = metricMode === "casos" ? "casos" : metricMode === "bayes" ? "/100k (Bayes)" : "/100k";

  return (
    <div className="trend-box">
      <div className="section-header">
        <div>
          <h3>Trajetória Semanal de Dengue (SINAN) — {municipioNome}</h3>
          <p className="section-desc">
            Últimas <strong>{weekly.length} SE</strong> • Pico em{" "}
            <strong>
              {peak.pt.ano}/SE{String(peak.pt.periodo_num).padStart(2, "0")}
            </strong>{" "}
            ({peak.v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} {unitLabel}) • Última SE registrada:{" "}
            <strong>
              {last.pt.ano}/SE{String(last.pt.periodo_num).padStart(2, "0")}
            </strong>{" "}
            ({last.v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })} {unitLabel}).
          </p>
        </div>
        <span className="badge">
          {metricMode === "casos" ? "Casos brutos" : metricMode === "bayes" ? "Bayesiana empírica" : "Taxa bruta /100k"}
        </span>
      </div>

      <div className="trend-svg-wrap">
        <svg viewBox={`0 0 ${width} ${height}`} className="trend-svg" role="img" aria-label="Curva semanal">
          <defs>
            <linearGradient id="epiAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill="url(#epiAreaGrad)" />
          <polyline
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polyline}
          />
          {points.map((p, i) => (
            <g key={`${p.pt.ano}-${p.pt.periodo_num}-${i}`}>
              <circle
                cx={p.x}
                cy={p.y}
                r={p === peak || p === last ? 4.5 : 2.6}
                fill={p === peak ? "#eab308" : p === last ? "#22c55e" : "#7dd3fc"}
              >
                <title>
                  {`${p.pt.ano}/SE${String(p.pt.periodo_num).padStart(2, "0")}: ${p.v.toLocaleString("pt-BR", {
                    maximumFractionDigits: 2,
                  })} ${unitLabel}`}
                </title>
              </circle>
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
}
