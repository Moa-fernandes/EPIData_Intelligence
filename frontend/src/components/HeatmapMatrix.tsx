import type { SeriesPoint } from "../services/api";

interface HeatmapMatrixProps {
  municipioNome: string;
  selectedEixo: string;
  janela: string;
  anoFiltro: string;
  metricMode: "casos" | "taxa" | "bayes";
  series: SeriesPoint[];
}

interface RowConfig {
  key: string;
  label: string;
  gran: "se" | "mes";
  badge: string;
  eixoGroup: string;
}

const SEMANAIS_ROWS: RowConfig[] = [
  { key: "dengue_sinan", label: "Dengue (SINAN)", gran: "se", badge: "Ano/SE", eixoGroup: "dengue_se" },
];

const MENSAIS_ROWS: RowConfig[] = [
  { key: "sih_a08", label: "Internação A08 (SIH)", gran: "mes", badge: "Ano/Mês", eixoGroup: "a08_proxy" },
  { key: "sim_a08", label: "Óbito A08 (SIM)", gran: "mes", badge: "Ano/Mês", eixoGroup: "a08_proxy" },
  { key: "sih_a09", label: "Internação A09 (SIH)", gran: "mes", badge: "Ano/Mês", eixoGroup: "a09_proxy" },
  { key: "sim_a09", label: "Óbito A09 (SIM)", gran: "mes", badge: "Ano/Mês", eixoGroup: "a09_proxy" },
];

function visibleColsCount(janela: string): number {
  if (janela === "14d") return 4;
  if (janela === "28d") return 8;
  return 12;
}

function formatExplicitPeriod(pt: SeriesPoint): { code: string; sortKey: number; refDate: string } {
  const pStr = String(pt.periodo_num).padStart(2, "0");
  if (pt.granularidade === "se") {
    return {
      code: pt.periodo_rotulo || `${pt.ano}/SE${pStr}`,
      sortKey: pt.ano * 100 + pt.periodo_num,
      refDate: pt.data_referencia || `${pt.ano} • Semana Epidemiológica ${pStr}`,
    };
  }
  const mesClamped = Math.max(1, Math.min(12, pt.periodo_num));
  const mStr = String(mesClamped).padStart(2, "0");
  return {
    code: pt.periodo_rotulo || `${pt.ano}/M${mStr}`,
    sortKey: pt.ano * 100 + mesClamped,
    refDate: pt.data_referencia || `${pt.ano}-${mStr}-01 (Competência mensal)`,
  };
}

function formatCasosCell(qtd: number | undefined, isFocused: boolean): { text: string; cls: string } {
  if (qtd === undefined || qtd === 0) return { text: "0", cls: "matrix-cell" };
  if (qtd < 5) return { text: "<5", cls: isFocused ? "matrix-cell heat-mid" : "matrix-cell heat-low" };
  if (qtd < 15) return { text: String(qtd), cls: "matrix-cell heat-mid" };
  return { text: String(qtd), cls: "matrix-cell heat-high" };
}

function formatRateCell(val: number | undefined): { text: string; cls: string } {
  if (val === undefined || val <= 0) return { text: "0,0", cls: "matrix-cell" };
  if (val < 10) return { text: val.toFixed(1).replace(".", ","), cls: "matrix-cell heat-low" };
  if (val < 50) return { text: val.toFixed(1).replace(".", ","), cls: "matrix-cell heat-mid" };
  return { text: val.toFixed(1).replace(".", ","), cls: "matrix-cell heat-high" };
}

interface GranularityBlockProps {
  title: string;
  subtitle: string;
  rows: RowConfig[];
  cols: { code: string; sortKey: number; refDate: string }[];
  selectedEixo: string;
  metricMode: "casos" | "taxa" | "bayes";
  priorRate: number;
  casosMap: Map<string, number>;
  taxaMap: Map<string, number>;
  refMap: Map<string, string>;
}

function GranularityBlock({
  title,
  subtitle,
  rows,
  cols,
  selectedEixo,
  metricMode,
  priorRate,
  casosMap,
  taxaMap,
  refMap,
}: GranularityBlockProps) {
  const orderedRows = [...rows].sort((a, b) => {
    const aMatch = a.eixoGroup === selectedEixo ? 0 : 1;
    const bMatch = b.eixoGroup === selectedEixo ? 0 : 1;
    return aMatch - bMatch;
  });

  const activeCols = cols.length > 0 ? cols : [{ code: "Sem dados", sortKey: 0, refDate: "Sem ocorrência no recorte" }];

  return (
    <div style={{ marginTop: 14 }}>
      <div className="section-header" style={{ marginBottom: 8 }}>
        <div>
          <h3>{title}</h3>
          <p className="section-desc">{subtitle}</p>
        </div>
      </div>

      <div className="matrix-wrap">
        <div
          className="matrix-grid"
          style={{
            gridTemplateColumns: `195px repeat(${activeCols.length}, minmax(82px, 1fr))`,
          }}
        >
          <div className="matrix-header-cell">Indicador</div>
          {activeCols.map((c) => (
            <div key={`${title}-${c.sortKey}-${c.code}`} className="matrix-header-cell" title={c.refDate}>
              {c.code}
            </div>
          ))}

          {orderedRows.map((row) => {
            const isFocused = row.eixoGroup === selectedEixo;
            return (
              <div key={row.key} style={{ display: "contents" }}>
                <div className={`matrix-row-label ${isFocused ? "focused" : ""}`}>
                  <span>{row.label}</span>
                  <span className="matrix-row-badge">{row.badge}</span>
                </div>
                {activeCols.map((c) => {
                  const cellKey = `${row.key}|${c.code}`;
                  const qtd = casosMap.get(cellKey);
                  const taxa = taxaMap.get(cellKey);
                  const bayes =
                    taxa !== undefined
                      ? (100_000 / (100_000 + 100_000)) * priorRate + (100_000 / (100_000 + 100_000)) * taxa
                      : undefined;

                  const cell =
                    metricMode === "casos"
                      ? formatCasosCell(qtd, isFocused)
                      : metricMode === "bayes"
                      ? formatRateCell(bayes)
                      : formatRateCell(taxa);

                  const dataRef = refMap.get(cellKey) || c.refDate;

                  return (
                    <div
                      key={`${row.key}-${c.code}`}
                      className={cell.cls}
                      title={`${row.label} • ${c.code} (${dataRef}): ${qtd ?? 0} casos${
                        taxa !== undefined ? ` • Taxa: ${taxa.toFixed(2)}/100k` : ""
                      }${bayes !== undefined ? ` • Bayes: ${bayes.toFixed(2)}/100k` : ""}`}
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

export function HeatmapMatrix({
  municipioNome,
  selectedEixo,
  janela,
  anoFiltro,
  metricMode,
  series,
}: HeatmapMatrixProps) {
  const limit = visibleColsCount(janela);
  const filteredSeries = series.filter((pt) => anoFiltro === "all" || String(pt.ano) === anoFiltro);

  const ratesPool = filteredSeries
    .map((pt) => pt.taxa_100k)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const priorRate =
    ratesPool.length > 0 ? ratesPool.reduce((acc, v) => acc + v, 0) / ratesPool.length : 15.0;

  const casosMap = new Map<string, number>();
  const taxaMap = new Map<string, number>();
  const refMap = new Map<string, string>();
  const seColsMap = new Map<number, { code: string; sortKey: number; refDate: string }>();
  const mesColsMap = new Map<number, { code: string; sortKey: number; refDate: string }>();

  for (const pt of filteredSeries) {
    const info = formatExplicitPeriod(pt);
    const cellKey = `${pt.eixo}|${info.code}`;
    casosMap.set(cellKey, (casosMap.get(cellKey) || 0) + pt.casos_brutos);
    refMap.set(cellKey, info.refDate);

    const rawRate =
      metricMode === "bayes" && pt.taxa_bayesiana_100k !== null && pt.taxa_bayesiana_100k !== undefined
        ? pt.taxa_bayesiana_100k
        : pt.taxa_100k !== null && pt.taxa_100k !== undefined
        ? pt.taxa_100k
        : undefined;

    if (rawRate !== undefined) {
      taxaMap.set(cellKey, (taxaMap.get(cellKey) || 0) + rawRate);
    }

    if (pt.granularidade === "se") {
      seColsMap.set(info.sortKey, info);
    } else {
      mesColsMap.set(info.sortKey, info);
    }
  }

  const seCols = Array.from(seColsMap.values())
    .sort((a, b) => a.sortKey - b.sortKey)
    .slice(-limit);

  const mesCols = Array.from(mesColsMap.values())
    .sort((a, b) => a.sortKey - b.sortKey)
    .slice(-limit);

  return (
    <div>
      <div className="section-header">
        <div>
          <h2>Séries Temporais Alinhadas — {municipioNome}</h2>
          <p className="section-desc">
            Granularidades separadas cronologicamente por <strong>Ano/SE</strong> (semanas epidemiológicas) e{" "}
            <strong>Ano/Mês</strong> (competência/ocorrência mensal) para evitar confusão entre escalas.
          </p>
        </div>

        <div className="legend-row">
          <span className="legend-chip">
            <span className="legend-swatch" style={{ background: "#13233d" }} /> 0
          </span>
          <span className="legend-chip">
            <span className="legend-swatch" style={{ background: "#1d4ed8" }} />{" "}
            {metricMode === "casos" ? "<5" : "<10/100k"}
          </span>
          <span className="legend-chip">
            <span className="legend-swatch" style={{ background: "#0284c7" }} />{" "}
            {metricMode === "casos" ? "5–14" : "10–49,9"}
          </span>
          <span className="legend-chip">
            <span className="legend-swatch" style={{ background: "#eab308" }} />{" "}
            {metricMode === "casos" ? "≥15" : "≥50"}
          </span>
        </div>
      </div>

      <GranularityBlock
        title="Série Semanal (Ano/SE)"
        subtitle={`Últimas ${seCols.length || limit} semanas epidemiológicas ordenadas cronologicamente (${anoFiltro === "all" ? "2023–2026" : anoFiltro}).`}
        rows={SEMANAIS_ROWS}
        cols={seCols}
        selectedEixo={selectedEixo}
        metricMode={metricMode}
        priorRate={priorRate}
        casosMap={casosMap}
        taxaMap={taxaMap}
        refMap={refMap}
      />

      <GranularityBlock
        title="Séries Mensais (Ano/Mês)"
        subtitle={`Últimos ${mesCols.length || limit} meses de competência/ocorrência ordenados cronologicamente (SIH e SIM).`}
        rows={MENSAIS_ROWS}
        cols={mesCols}
        selectedEixo={selectedEixo}
        metricMode={metricMode}
        priorRate={priorRate}
        casosMap={casosMap}
        taxaMap={taxaMap}
        refMap={refMap}
      />
    </div>
  );
}
