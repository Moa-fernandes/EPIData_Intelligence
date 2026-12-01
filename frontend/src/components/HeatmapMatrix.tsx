import type { SeriesPoint } from "../services/api";

interface HeatmapMatrixProps {
  municipioNome: string;
  selectedEixo: string;
  janela: string;
  anoFiltro: string;
  metricMode: "casos" | "taxa";
  series: SeriesPoint[];
}

const ALL_PERIODOS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const EIXOS_LINHAS = [
  {
    key: "dengue_sinan",
    label: "SINAN Dengue",
    unidade: "Semana Epidemiológica (SE)",
    eixoGroup: "dengue_se",
  },
  {
    key: "sih_a08",
    label: "SIH Internações CID A08",
    unidade: "Mês de competência (Proxy Viral)",
    eixoGroup: "a08_proxy",
  },
  {
    key: "sim_a08",
    label: "SIM Óbitos CID A08",
    unidade: "Mês de ocorrência (Proxy Viral)",
    eixoGroup: "a08_proxy",
  },
  {
    key: "sih_a09",
    label: "SIH Internações CID A09",
    unidade: "Mês de competência (Proxy Amplo)",
    eixoGroup: "a09_proxy",
  },
  {
    key: "sim_a09",
    label: "SIM Óbitos CID A09",
    unidade: "Mês de ocorrência (Proxy Amplo)",
    eixoGroup: "a09_proxy",
  },
];

function visiblePeriodsCount(janela: string): number {
  if (janela === "14d") return 4;
  if (janela === "28d") return 8;
  return 12;
}

function janelaLabel(janela: string): string {
  if (janela === "14d") return "Recorte curto (4 períodos)";
  if (janela === "28d") return "Recorte médio (8 períodos)";
  return "Recorte anual (12 períodos)";
}

function formatCasosCell(qtd: number | undefined, isFocused: boolean): { text: string; cls: string } {
  if (qtd === undefined || qtd === 0) {
    return { text: "0", cls: "matrix-cell" };
  }
  if (qtd < 5) {
    return { text: "<5", cls: isFocused ? "matrix-cell heat-mid" : "matrix-cell heat-low" };
  }
  if (qtd < 15) {
    return { text: String(qtd), cls: "matrix-cell heat-mid" };
  }
  return { text: String(qtd), cls: "matrix-cell heat-high" };
}

function formatTaxaCell(taxa: number | undefined): { text: string; cls: string } {
  if (taxa === undefined || taxa <= 0) {
    return { text: "0,0", cls: "matrix-cell" };
  }
  if (taxa < 10) {
    return { text: taxa.toFixed(1).replace(".", ","), cls: "matrix-cell heat-low" };
  }
  if (taxa < 50) {
    return { text: taxa.toFixed(1).replace(".", ","), cls: "matrix-cell heat-mid" };
  }
  return { text: taxa.toFixed(1).replace(".", ","), cls: "matrix-cell heat-high" };
}

export function HeatmapMatrix({
  municipioNome,
  selectedEixo,
  janela,
  anoFiltro,
  metricMode,
  series,
}: HeatmapMatrixProps) {
  const colsCount = visiblePeriodsCount(janela);
  const periodos = ALL_PERIODOS.slice(0, colsCount);

  const casosLookup = new Map<string, number>();
  const taxaLookup = new Map<string, number>();
  let totalCasosJanela = 0;

  for (const pt of series) {
    if (anoFiltro !== "all" && String(pt.ano) !== anoFiltro) continue;
    const key = `${pt.eixo}:${pt.periodo_num}`;
    casosLookup.set(key, (casosLookup.get(key) || 0) + pt.casos_brutos);
    if (pt.taxa_100k !== null && pt.taxa_100k !== undefined) {
      taxaLookup.set(key, (taxaLookup.get(key) || 0) + pt.taxa_100k);
    }
    if (periodos.includes(pt.periodo_num)) {
      totalCasosJanela += pt.casos_brutos;
    }
  }

  const orderedRows = [...EIXOS_LINHAS].sort((a, b) => {
    const aMatch = a.eixoGroup === selectedEixo ? 0 : 1;
    const bMatch = b.eixoGroup === selectedEixo ? 0 : 1;
    return aMatch - bMatch;
  });

  return (
    <div>
      <div className="section-header">
        <div>
          <h2>Matriz de Série por Período — {municipioNome}</h2>
          <p className="section-desc">
            Cada coluna (Período 1 a Período {colsCount}) representa a posição sequencial do período na série
            (Semana Epidemiológica no SINAN; Mês de competência/ocorrência no SIH/SIM) • {janelaLabel(janela)} •{" "}
            <strong>{totalCasosJanela.toLocaleString("pt-BR")}</strong> registros no recorte.
          </p>
        </div>

        <div className="legend-row" aria-label="Legenda de intensidade">
          {metricMode === "casos" ? (
            <>
              <span className="legend-chip">
                <span className="legend-swatch" style={{ background: "#13233d" }} /> 0 registros
              </span>
              <span className="legend-chip">
                <span className="legend-swatch" style={{ background: "#1d4ed8" }} /> &lt;5 (sigilo)
              </span>
              <span className="legend-chip">
                <span className="legend-swatch" style={{ background: "#0284c7" }} /> 5–14
              </span>
              <span className="legend-chip">
                <span className="legend-swatch" style={{ background: "#eab308" }} /> ≥15
              </span>
            </>
          ) : (
            <>
              <span className="legend-chip">
                <span className="legend-swatch" style={{ background: "#13233d" }} /> 0,0 /100k
              </span>
              <span className="legend-chip">
                <span className="legend-swatch" style={{ background: "#1d4ed8" }} /> &lt;10 /100k
              </span>
              <span className="legend-chip">
                <span className="legend-swatch" style={{ background: "#0284c7" }} /> 10–49,9 /100k
              </span>
              <span className="legend-chip">
                <span className="legend-swatch" style={{ background: "#eab308" }} /> ≥50 /100k
              </span>
            </>
          )}
        </div>
      </div>

      <div className="matrix-wrap">
        <div
          className="matrix-grid"
          style={{
            gridTemplateColumns: `215px repeat(${colsCount}, minmax(56px, 1fr))`,
          }}
        >
          <div className="matrix-header-cell">Indicador / Fonte</div>
          {periodos.map((p) => (
            <div key={p} className="matrix-header-cell" title={`Período sequencial ${p} na série`}>
              Período {p}
            </div>
          ))}

          {orderedRows.map((row) => {
            const isFocused = row.eixoGroup === selectedEixo;
            return (
              <div key={row.key} style={{ display: "contents" }}>
                <div
                  className={`matrix-row-label ${isFocused ? "focused" : ""}`}
                  title={`${row.label} — ${row.unidade}`}
                >
                  <div className="matrix-row-title">{row.label}</div>
                  <div className="matrix-row-sub">{row.unidade}</div>
                </div>
                {periodos.map((p) => {
                  const qtd = casosLookup.get(`${row.key}:${p}`);
                  const taxa = taxaLookup.get(`${row.key}:${p}`);
                  const cell =
                    metricMode === "taxa"
                      ? formatTaxaCell(taxa)
                      : formatCasosCell(qtd, isFocused);

                  return (
                    <div
                      key={`${row.key}-${p}`}
                      className={cell.cls}
                      title={`${row.label} • Período ${p} (${row.unidade}): ${qtd ?? 0} casos | Taxa: ${
                        taxa !== undefined ? taxa.toFixed(2) : "—"
                      } / 100k hab.`}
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
    </div>
  );
}
