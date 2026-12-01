import type { SeriesPoint } from "../services/api";

interface HeatmapMatrixProps {
  municipioNome: string;
  selectedEixo: string;
  janela: string;
  series: SeriesPoint[];
}

const ALL_PERIODOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const EIXOS_LINHAS = [
  { key: "dengue_sinan", label: "SINAN Dengue (SE)", eixoGroup: "dengue_se" },
  { key: "sih_a08", label: "SIH Proxy A08 (Mês)", eixoGroup: "a08_proxy" },
  { key: "sim_a08", label: "SIM Proxy A08 (Mês)", eixoGroup: "a08_proxy" },
  { key: "sih_a09", label: "SIH Proxy A09 (Mês)", eixoGroup: "a09_proxy" },
  { key: "sim_a09", label: "SIM Proxy A09 (Mês)", eixoGroup: "a09_proxy" },
];

function visiblePeriodsCount(janela: string): number {
  if (janela === "14d") return 4;
  if (janela === "28d") return 8;
  return 12;
}

function formatCell(qtd: number | undefined, isFocused: boolean): { text: string; cls: string } {
  if (qtd === undefined || qtd === 0) {
    return { text: isFocused ? "0·" : "0", cls: "matrix-cell" };
  }
  if (qtd < 5) {
    return { text: "<5", cls: isFocused ? "matrix-cell heat-mid" : "matrix-cell heat-low" };
  }
  if (qtd < 15) {
    return { text: String(qtd), cls: "matrix-cell heat-mid" };
  }
  return { text: String(qtd), cls: "matrix-cell heat-high" };
}

export function HeatmapMatrix({
  municipioNome,
  selectedEixo,
  janela,
  series,
}: HeatmapMatrixProps) {
  const colsCount = visiblePeriodsCount(janela);
  const periodos = ALL_PERIODOS.slice(0, colsCount);

  const lookup = new Map<string, number>();
  for (const pt of series) {
    const key = `${pt.eixo}:${pt.periodo_num}`;
    lookup.set(key, (lookup.get(key) || 0) + pt.casos_brutos);
  }

  const orderedRows = [...EIXOS_LINHAS].sort((a, b) => {
    const aMatch = a.eixoGroup === selectedEixo ? 0 : 1;
    const bMatch = b.eixoGroup === selectedEixo ? 0 : 1;
    return aMatch - bMatch;
  });

  return (
    <div>
      <h2>
        Matriz Temporal — {municipioNome} ({selectedEixo} • {janela})
      </h2>
      <div
        className="matrix-grid"
        style={{
          gridTemplateColumns: `165px repeat(${colsCount}, minmax(36px, 1fr))`,
        }}
      >
        <div className="matrix-cell" style={{ background: "transparent" }} />
        {periodos.map((p) => (
          <div key={p} className="matrix-cell" style={{ fontWeight: 700 }}>
            P{String(p).padStart(2, "0")}
          </div>
        ))}

        {orderedRows.map((row) => {
          const isFocused = row.eixoGroup === selectedEixo;
          return (
            <div key={row.key} style={{ display: "contents" }}>
              <div
                className="matrix-row-label"
                style={{
                  outline: isFocused ? "1px solid rgba(34, 211, 238, 0.55)" : "none",
                  color: isFocused ? "#ecfeff" : undefined,
                }}
              >
                {row.label}
              </div>
              {periodos.map((p) => {
                const qtd = lookup.get(`${row.key}:${p}`);
                const cell = formatCell(qtd, isFocused);
                return (
                  <div
                    key={`${row.key}-${p}`}
                    className={cell.cls}
                    title={`${row.label} • P${String(p).padStart(2, "0")} (${janela}): ${qtd ?? 0} registros`}
                  >
                    {cell.text}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
