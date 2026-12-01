import type { SeriesPoint } from "../services/api";

interface HeatmapMatrixProps {
  municipioNome: string;
  selectedEixo: string;
  series: SeriesPoint[];
}

const PERIODOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const EIXOS_LINHAS = [
  { key: "sih_a08", label: "SIH Proxy A08 (Mês)" },
  { key: "sih_a09", label: "SIH Proxy A09 (Mês)" },
  { key: "sim_a08", label: "SIM Proxy A08 (Mês)" },
  { key: "sim_a09", label: "SIM Proxy A09 (Mês)" },
  { key: "dengue_sinan", label: "SINAN Dengue (SE)" },
];

function formatCell(qtd: number | undefined): { text: string; cls: string } {
  if (qtd === undefined || qtd === 0) {
    return { text: "0", cls: "matrix-cell" };
  }
  if (qtd < 5) {
    return { text: "<5", cls: "matrix-cell heat-low" };
  }
  if (qtd < 15) {
    return { text: String(qtd), cls: "matrix-cell heat-mid" };
  }
  return { text: String(qtd), cls: "matrix-cell heat-high" };
}

export function HeatmapMatrix({ municipioNome, selectedEixo, series }: HeatmapMatrixProps) {
  const lookup = new Map<string, number>();
  for (const pt of series) {
    const key = `${pt.eixo}:${pt.periodo_num}`;
    lookup.set(key, (lookup.get(key) || 0) + pt.casos_brutos);
  }

  return (
    <div>
      <h2>
        Matriz Temporal (PostgreSQL) — {municipioNome} • Foco: {selectedEixo}
      </h2>
      <div
        className="matrix-grid"
        style={{ gridTemplateColumns: "165px repeat(12, minmax(36px, 1fr))" }}
      >
        <div className="matrix-cell" style={{ background: "transparent" }} />
        {PERIODOS.map((p) => (
          <div key={p} className="matrix-cell" style={{ fontWeight: 700 }}>
            P{String(p).padStart(2, "0")}
          </div>
        ))}

        {EIXOS_LINHAS.map((row) => (
          <div key={row.key} style={{ display: "contents" }}>
            <div
              className="matrix-row-label"
              style={{
                outline:
                  (selectedEixo === "a08_proxy" && row.key.endsWith("_a08")) ||
                  (selectedEixo === "a09_proxy" && row.key.endsWith("_a09")) ||
                  (selectedEixo === "dengue_se" && row.key === "dengue_sinan")
                    ? "1px solid rgba(34, 211, 238, 0.55)"
                    : "none",
              }}
            >
              {row.label}
            </div>
            {PERIODOS.map((p) => {
              const qtd = lookup.get(`${row.key}:${p}`);
              const cell = formatCell(qtd);
              return (
                <div
                  key={`${row.key}-${p}`}
                  className={cell.cls}
                  title={`${row.label} • Período ${p}: ${qtd ?? 0} casos`}
                >
                  {cell.text}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
