import { useEffect, useMemo, useState } from "react";
import { fetchSummary, getExportUrl, type SummaryResponse } from "../services/api";
import { TopBar, type PageView, type ThemeMode } from "../components/TopBar";
import { HeatmapMatrix } from "../components/HeatmapMatrix";
import { TrendSparkline } from "../components/TrendSparkline";
import { InspectorPanel, type InspectedSelection } from "../components/InspectorPanel";

const EIXOS = [
  { id: "dengue_se", label: "Dengue (SINAN)", tag: "SE", desc: "Notificação semanal (Ano/SE)" },
  { id: "a08_proxy", label: "Gastroenterite A08", tag: "Proxy", desc: "SIH e SIM — CID-10 A08 (Ano/Mês)" },
  { id: "a09_proxy", label: "Diarreia / GE A09", tag: "Amplo", desc: "SIH e SIM — CID-10 A09 (Ano/Mês)" },
  { id: "clima_lag", label: "Clima Defasado", tag: "0–8 SE", desc: "Correlação chuva/temp (0–8 SE)" },
];

export function DashboardPage() {
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedMunicipio, setSelectedMunicipio] = useState<string>("3304557");
  const [selectedEixo, setSelectedEixo] = useState<string>("dengue_se");
  const [janela, setJanela] = useState<string>("28d");
  const [anoFiltro, setAnoFiltro] = useState<string>("all");
  const [metricMode, setMetricMode] = useState<"casos" | "taxa" | "bayes">("casos");
  const [activeView, setActiveView] = useState<PageView>("overview");
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem("epidata_theme");
      return saved === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });
  const [search, setSearch] = useState<string>("");
  const [selection, setSelection] = useState<InspectedSelection>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchSummary(selectedMunicipio)
      .then((data) => {
        if (!active) return;
        setSummary(data);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (!active) return;
        setError(err.message || "Falha ao carregar dados analíticos.");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedMunicipio]);

  useEffect(() => {
    setSelection(null);
  }, [selectedMunicipio, anoFiltro, activeView]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", themeMode);
    try {
      localStorage.setItem("epidata_theme", themeMode);
    } catch {
      // ignora erro de storage
    }
  }, [themeMode]);

  const filteredMunicipios = useMemo(() => {
    const list = summary?.municipios || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (m) => m.nome.toLowerCase().includes(q) || m.codigo_ibge_7.includes(q) || m.codigo_ibge_6.includes(q)
    );
  }, [summary, search]);

  const activeMunObj = useMemo(() => {
    return (
      summary?.municipios.find((m) => m.codigo_ibge_7 === selectedMunicipio) ||
      summary?.municipios[0] || {
        codigo_ibge_7: "3304557",
        codigo_ibge_6: "330455",
        nome: "Rio de Janeiro",
        populacao: 6731133,
      }
    );
  }, [summary, selectedMunicipio]);

  const activeEixoObj = useMemo(() => {
    return EIXOS.find((e) => e.id === selectedEixo) || EIXOS[0];
  }, [selectedEixo]);

  const latestClima = useMemo(() => {
    const arr = summary?.clima_semanal || [];
    return arr.length > 0 ? arr[arr.length - 1] : null;
  }, [summary]);

  const peakLag = useMemo(() => {
    const lags = summary?.lag_correlations || [];
    let bestLag: number | null = null;
    let bestScore = -1;
    for (const item of lags) {
      const cPrec = item.corr_precipitacao !== null ? Math.abs(item.corr_precipitacao) : 0;
      const cTemp = item.corr_temperatura !== null ? Math.abs(item.corr_temperatura) : 0;
      const score = Math.max(cPrec, cTemp);
      if (score > bestScore && score > 0) {
        bestScore = score;
        bestLag = item.lag_semanas;
      }
    }
    return bestLag;
  }, [summary]);

  const selectedCellKey = selection?.kind === "cell" ? `${selection.eixoKey}|${selection.periodoCode}` : null;

  return (
    <div className="shell-modern">
      <TopBar
        municipios={filteredMunicipios.length > 0 ? filteredMunicipios : summary?.municipios || []}
        selectedMunicipio={selectedMunicipio}
        onSelectMunicipio={setSelectedMunicipio}
        janela={janela}
        onSelectJanela={setJanela}
        anoFiltro={anoFiltro}
        onSelectAno={setAnoFiltro}
        metricMode={metricMode}
        onSelectMetricMode={setMetricMode}
        activeView={activeView}
        onSelectView={setActiveView}
        search={search}
        onSearchChange={setSearch}
        themeMode={themeMode}
        onToggleTheme={() => setThemeMode((prev) => (prev === "dark" ? "light" : "dark"))}
      />

      <div className="body-layout">
        <aside className="left-rail">
          <div className="rail-block">
            <div className="rail-title">Eixos Temáticos</div>
            <div className="rail-eixos">
              {EIXOS.map((ex) => (
                <button
                  type="button"
                  key={ex.id}
                  className={`rail-eixo-btn ${selectedEixo === ex.id ? "is-active" : ""}`}
                  onClick={() => setSelectedEixo(ex.id)}
                >
                  <div className="rail-eixo-head">
                    <span>{ex.label}</span>
                    <span className="rail-badge">{ex.tag}</span>
                  </div>
                  <small>{ex.desc}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="rail-block">
            <div className="rail-title">Municípios ({filteredMunicipios.length})</div>
            <div className="rail-mun-scroll">
              {filteredMunicipios.map((m) => (
                <button
                  type="button"
                  key={m.codigo_ibge_7}
                  className={`rail-mun-btn ${m.codigo_ibge_7 === selectedMunicipio ? "is-active" : ""}`}
                  onClick={() => setSelectedMunicipio(m.codigo_ibge_7)}
                >
                  <span>{m.nome}</span>
                  <small>{m.codigo_ibge_7}</small>
                </button>
              ))}
            </div>
          </div>

          <div className="rail-actions">
            <a className="action-btn primary" href={getExportUrl(selectedMunicipio, "csv")} download>
              Exportar CSV (&lt;5 oculto)
            </a>
            <a className="action-btn" href={getExportUrl(selectedMunicipio, "json")} target="_blank" rel="noreferrer">
              Exportar JSON
            </a>
          </div>
        </aside>

        <main className="content-area">
          {loading && <div className="banner-msg">Carregando dados do warehouse...</div>}
          {error && <div className="banner-msg error">Erro: {error}</div>}

          {!loading && !error && (
            <>
              <section className="stats-strip">
                <div className="stat-box">
                  <span className="stat-label">Municípios RJ</span>
                  <strong className="stat-num">{summary?.total_municipios ?? 92}</strong>
                  <small className="stat-sub">92 municípios harmonizados</small>
                </div>
                <div className="stat-box">
                  <span className="stat-label">População ({summary?.periodo_sidra || "SIDRA"})</span>
                  <strong className="stat-num">
                    {(activeMunObj.populacao ?? summary?.populacao_total_sidra ?? 0).toLocaleString("pt-BR")}
                  </strong>
                  <small className="stat-sub">{activeMunObj.nome}</small>
                </div>
                <div className="stat-box">
                  <span className="stat-label">Ano / Janela</span>
                  <strong className="stat-num">
                    {anoFiltro === "all" ? "2023–2026" : anoFiltro} • {janela}
                  </strong>
                  <small className="stat-sub">
                    {metricMode === "casos" ? "Casos brutos" : metricMode === "bayes" ? "Bayesiana empírica" : "Taxa /100k"}
                  </small>
                </div>
                <div className="stat-box">
                  <span className="stat-label">Eixo Ativo</span>
                  <strong className="stat-num">{activeEixoObj.label}</strong>
                  <small className="stat-sub">{activeEixoObj.desc}</small>
                </div>
              </section>

              {activeView === "overview" && (
                <div className="overview-stack">
                  <TrendSparkline
                    municipioNome={activeMunObj.nome}
                    anoFiltro={anoFiltro}
                    metricMode={metricMode}
                    series={summary?.series || []}
                  />
                  <InspectorPanel selection={selection} onClear={() => setSelection(null)} />
                </div>
              )}

              {activeView === "charts" && (
                <div className="overview-stack">
                  <TrendSparkline
                    municipioNome={activeMunObj.nome}
                    anoFiltro={anoFiltro}
                    metricMode={metricMode}
                    series={summary?.series || []}
                  />
                  <div className="panel-card">
                    <h3>Resumo de Defasagem Climática (0–8 SE) — {activeMunObj.nome}</h3>
                    <p className="panel-muted">
                      Maior magnitude absoluta observada em <strong>{peakLag !== null ? `-${peakLag} SE` : "—"}</strong>.
                      Clique em uma defasagem para inspeção estatística completa.
                    </p>
                    <div className="lag-row-grid">
                      {(summary?.lag_correlations || []).map((item) => (
                        <button
                          type="button"
                          key={item.lag_semanas}
                          className={`lag-tile ${peakLag === item.lag_semanas ? "is-peak" : ""}`}
                          onClick={() =>
                            setSelection({
                              kind: "lag",
                              municipioNome: activeMunObj.nome,
                              lag: item,
                            })
                          }
                        >
                          <div className="lag-tile-top">
                            <strong>{item.lag_semanas === 0 ? "0 SE" : `-${item.lag_semanas} SE`}</strong>
                            <span>n={item.n_observacoes}</span>
                          </div>
                          <div className="lag-tile-line">
                            <span>Chuva r:</span>
                            <strong>{item.corr_precipitacao ?? "—"}</strong>
                          </div>
                          <div className="lag-tile-line">
                            <span>Temp r:</span>
                            <strong>{item.corr_temperatura ?? "—"}</strong>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                  <InspectorPanel selection={selection} onClear={() => setSelection(null)} />
                </div>
              )}

              {activeView === "tables" && (
                <div className="overview-stack">
                  <HeatmapMatrix
                    municipioNome={activeMunObj.nome}
                    populacao={activeMunObj.populacao}
                    selectedEixo={selectedEixo}
                    janela={janela}
                    anoFiltro={anoFiltro}
                    metricMode={metricMode}
                    series={summary?.series || []}
                    selectedCellKey={selectedCellKey}
                    onSelectCell={(cell) => setSelection(cell)}
                  />
                  <InspectorPanel selection={selection} onClear={() => setSelection(null)} />
                </div>
              )}

              {activeView === "climate" && (
                <div className="overview-stack">
                  <div className="panel-card">
                    <div className="panel-head">
                      <div>
                        <h3>Defasagem Climática (0–8 Semanas) — {activeMunObj.nome}</h3>
                        <p className="panel-muted">
                          Correlação de Pearson (r), tamanho amostral pareado (n), valor-p e IC95%.
                        </p>
                      </div>
                      {latestClima && (
                        <span className="pill-tag">
                          Estação {latestClima.codigo_estacao} ({latestClima.distancia_km ?? "?"} km) •{" "}
                          {latestClima.temp_media_c ?? "—"}°C • {latestClima.precipitacao_mm ?? "—"} mm
                        </span>
                      )}
                    </div>

                    <div className="lag-row-grid">
                      {(summary?.lag_correlations || []).map((item) => {
                        const isPeak = peakLag === item.lag_semanas;
                        const isSel = selection?.kind === "lag" && selection.lag.lag_semanas === item.lag_semanas;
                        return (
                          <button
                            type="button"
                            key={item.lag_semanas}
                            className={`lag-tile ${isPeak ? "is-peak" : ""} ${isSel ? "is-selected" : ""}`}
                            onClick={() =>
                              setSelection({
                                kind: "lag",
                                municipioNome: activeMunObj.nome,
                                lag: item,
                              })
                            }
                          >
                            <div className="lag-tile-top">
                              <strong>{item.lag_semanas === 0 ? "0 SE" : `-${item.lag_semanas} SE`}</strong>
                              {isPeak && <span className="peak-tag">Pico</span>}
                            </div>
                            <div className="lag-tile-line">
                              <span>Chuva r</span>
                              <strong>{item.corr_precipitacao ?? "—"}</strong>
                            </div>
                            <div className="lag-tile-sub">
                              n={item.n_observacoes} • p={item.p_valor_precipitacao ?? "—"}
                            </div>
                            <div className="lag-tile-line">
                              <span>Temp r</span>
                              <strong>{item.corr_temperatura ?? "—"}</strong>
                            </div>
                            <div className="lag-tile-sub">
                              IC95%{" "}
                              {item.ic95_temperatura ? `[${item.ic95_temperatura[0]}, ${item.ic95_temperatura[1]}]` : "—"}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <InspectorPanel selection={selection} onClear={() => setSelection(null)} />
                </div>
              )}
            </>
          )}

          <footer className="footer-bar">
            <span>EPIData Intelligence • Vigilância & Clima (RJ)</span>
            <span>Desenvolvido por Moacir Fernandes</span>
          </footer>
        </main>
      </div>
    </div>
  );
}
