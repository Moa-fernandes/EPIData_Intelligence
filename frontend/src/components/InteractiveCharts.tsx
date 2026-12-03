import { useMemo, useState } from "react";
import type { LagCorrelationItem, SeriesPoint } from "../services/api";
import { getMetricValue, METRIC_INFO } from "../utils/epidemiology";

interface InteractiveSeriesChartProps {
  title: string;
  subtitle: string;
  series: SeriesPoint[];
  metricMode: "casos" | "taxa" | "bayes";
}

export function InteractiveSeriesChart({ title, subtitle, series, metricMode }: InteractiveSeriesChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const ordered = useMemo(() => {
    return [...series].sort((a, b) => {
      if (a.ano !== b.ano) return a.ano - b.ano;
      return a.periodo_num - b.periodo_num;
    });
  }, [series]);

  if (ordered.length === 0) {
    return (
      <div className="surface-card">
        <h3 style={{ margin: "0 0 6px", fontSize: "1rem", color: "var(--text-primary)" }}>{title}</h3>
        <p className="section-desc">Nenhum registro encontrado para o filtro aplicado. Tente selecionar "Todos os anos" ou outro agravo.</p>
      </div>
    );
  }

  const values = ordered.map((pt) => getMetricValue(pt, metricMode));
  const rawMax = Math.max(...values);
  const maxVal = rawMax > 0 ? rawMax : 1;
  const W = 680;
  const H = 230;
  const PAD_L = 44;
  const PAD_R = 18;
  const PAD_T = 20;
  const PAD_B = 32;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;

  const coords = ordered.map((pt, i) => {
    const x = PAD_L + (ordered.length === 1 ? plotW / 2 : (i / (ordered.length - 1)) * plotW);
    const val = values[i];
    const y = PAD_T + plotH - (val / maxVal) * plotH;
    return { x, y, val, pt };
  });

  const linePath = coords.map((c, idx) => `${idx === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(PAD_T + plotH).toFixed(1)} Z`;

  const activeIndex = hoverIdx !== null && coords[hoverIdx] ? hoverIdx : coords.length - 1;
  const activeCoord = coords[activeIndex];
  const metricLabel = METRIC_INFO[metricMode].label;

  return (
    <div className="surface-card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 10 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1rem", color: "var(--text-primary)" }}>{title}</h3>
          <p className="section-desc">{subtitle}</p>
        </div>
        {activeCoord && (
          <div
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              border: "1px solid #14b8a6",
              background: "var(--bg-subtle)",
              fontSize: "0.8rem",
              fontWeight: 700,
              color: "var(--text-primary)",
            }}
          >
            {activeCoord.pt.ano} • {activeCoord.pt.periodo_rotulo || `SE ${activeCoord.pt.periodo_num}`}:{" "}
            <span style={{ color: "#2dd4bf" }}>
              {activeCoord.val.toLocaleString("pt-BR")} ({metricLabel})
            </span>
          </div>
        )}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        style={{ width: "100%", height: "auto", display: "block", overflow: "visible" }}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="epiCurveFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#0f766e" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {[0, 0.5, 1].map((step) => {
          const y = PAD_T + plotH - step * plotH;
          const labelVal = step * maxVal;
          const formatted = rawMax <= 5 ? labelVal.toFixed(1) : Math.round(labelVal).toLocaleString("pt-BR");
          return (
            <g key={step}>
              <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="var(--border-color)" strokeDasharray="4 4" />
              <text x={PAD_L - 8} y={y + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">
                {formatted}
              </text>
            </g>
          );
        })}

        <path d={areaPath} fill="url(#epiCurveFill)" />
        <path d={linePath} fill="none" stroke="#2dd4bf" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round" />

        {activeCoord && (
          <line
            x1={activeCoord.x}
            y1={PAD_T}
            x2={activeCoord.x}
            y2={PAD_T + plotH}
            stroke="#2dd4bf"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        )}

        {coords.map((c, idx) => {
          const isActive = idx === activeIndex;
          const sliceW = plotW / Math.max(coords.length, 1);
          return (
            <g key={idx}>
              <circle
                cx={c.x}
                cy={c.y}
                r={isActive ? 5.5 : 3.2}
                fill={isActive ? "#f43f5e" : "#2dd4bf"}
                stroke="#042f2e"
                strokeWidth="1.5"
              />
              <rect
                x={c.x - sliceW / 2}
                y={PAD_T}
                width={Math.max(sliceW, 10)}
                height={plotH}
                fill="transparent"
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHoverIdx(idx)}
                onClick={() => setHoverIdx(idx)}
              />
            </g>
          );
        })}

        <text x={PAD_L} y={H - 8} fontSize="11" fill="var(--text-muted)">
          {ordered[0].ano} • {ordered[0].periodo_rotulo || `SE ${ordered[0].periodo_num}`}
        </text>
        <text x={W - PAD_R} y={H - 8} textAnchor="end" fontSize="11" fill="var(--text-muted)">
          {ordered[ordered.length - 1].ano} • {ordered[ordered.length - 1].periodo_rotulo || `SE ${ordered[ordered.length - 1].periodo_num}`}
        </text>
      </svg>
    </div>
  );
}

export function ClimateLagChart({ lags }: { lags: LagCorrelationItem[] }) {
  if (!lags || lags.length === 0) {
    return (
      <div className="surface-card">
        <h3 style={{ margin: "0 0 6px", fontSize: "1rem", color: "var(--text-primary)" }}>Curva de Defasagem Climática (0–8 SE)</h3>
        <p className="section-desc">Sem dados de correlação climática disponíveis.</p>
      </div>
    );
  }

  const W = 640;
  const H = 220;
  const PAD_L = 44;
  const PAD_R = 18;
  const PAD_T = 22;
  const PAD_B = 32;
  const plotW = W - PAD_L - PAD_R;
  const plotH = H - PAD_T - PAD_B;
  const zeroY = PAD_T + plotH / 2;

  const points = lags.map((l, i) => {
    const x = PAD_L + (lags.length === 1 ? plotW / 2 : (i / (lags.length - 1)) * plotW);
    const rRain = Math.max(-1, Math.min(1, Number(l.corr_precipitacao) || 0));
    const rTemp = Math.max(-1, Math.min(1, Number(l.corr_temperatura) || 0));
    return {
      x,
      yRain: zeroY - rRain * (plotH / 2),
      yTemp: zeroY - rTemp * (plotH / 2),
      lag: l.lag_semanas,
    };
  });

  const rainPath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.yRain.toFixed(1)}`).join(" ");
  const tempPath = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.yTemp.toFixed(1)}`).join(" ");

  return (
    <div className="surface-card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
        <div>
          <h3 style={{ margin: 0, fontSize: "1rem", color: "var(--text-primary)" }}>Correlação Clima × Casos (0–8 Semanas Antes)</h3>
          <p className="section-desc">Índice r de Pearson (-1 a +1)</p>
        </div>
        <div style={{ display: "flex", gap: 12, fontSize: "0.78rem", fontWeight: 700 }}>
          <span style={{ color: "#38bdf8" }}>● Chuva (mm)</span>
          <span style={{ color: "#fbbf24" }}>● Temperatura (°C)</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }}>
        <line x1={PAD_L} y1={PAD_T} x2={W - PAD_R} y2={PAD_T} stroke="var(--border-color)" strokeDasharray="3 3" />
        <line x1={PAD_L} y1={zeroY} x2={W - PAD_R} y2={zeroY} stroke="var(--text-muted)" strokeOpacity="0.45" />
        <line x1={PAD_L} y1={PAD_T + plotH} x2={W - PAD_R} y2={PAD_T + plotH} stroke="var(--border-color)" strokeDasharray="3 3" />

        <text x={PAD_L - 8} y={PAD_T + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">+1.0</text>
        <text x={PAD_L - 8} y={zeroY + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">0.0</text>
        <text x={PAD_L - 8} y={PAD_T + plotH + 4} textAnchor="end" fontSize="11" fill="var(--text-muted)">-1.0</text>

        <path d={rainPath} fill="none" stroke="#38bdf8" strokeWidth="2.6" />
        <path d={tempPath} fill="none" stroke="#fbbf24" strokeWidth="2.6" />

        {points.map((p) => (
          <g key={p.lag}>
            <circle cx={p.x} cy={p.yRain} r="3.8" fill="#38bdf8" />
            <circle cx={p.x} cy={p.yTemp} r="3.8" fill="#fbbf24" />
            <text x={p.x} y={H - 8} textAnchor="middle" fontSize="11" fill="var(--text-muted)">
              {p.lag === 0 ? "Atual" : `-${p.lag} sem`}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
