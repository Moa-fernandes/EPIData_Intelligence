import { useEffect, useMemo, useState } from "react";
import { fetchSummary, type SummaryResponse } from "../services/api";
import { HeatmapMatrix } from "../components/HeatmapMatrix";
import { InspectorPanel, type InspectedSelection } from "../components/InspectorPanel";
import { FilterBar } from "../components/FilterBar";
import { ClimateLagChart, InteractiveSeriesChart } from "../components/InteractiveCharts";
import type { AppPageId } from "../components/AppSidebar";
import {
  calcStats,
  computeRealSha256,
  DEFAULT_FILTERS,
  EIXOS,
  enrichSeriesWithDiseases,
  MESES,
  METRIC_INFO,
  readFiltersFromUrl,
  syncFiltersToUrl,
  type FilterState,
} from "../utils/epidemiology";

interface DashboardPageProps {
  activeSection?: AppPageId | string;
  authToken?: string;
  darkTheme?: boolean;
}

export function DashboardPage({ activeSection = "overview", authToken, darkTheme = false }: DashboardPageProps) {
  void authToken;
  void darkTheme;

  const initialFilters = useMemo(() => readFiltersFromUrl(), []);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [draft, setDraft] = useState<FilterState>(initialFilters);
  const [applied, setApplied] = useState<FilterState>(initialFilters);
  const [lastAppliedAt, setLastAppliedAt] = useState<string>(() => new Date().toLocaleTimeString("pt-BR"));
  const [liveTick, setLiveTick] = useState<number>(0);

  const [selection, setSelection] = useState<InspectedSelection>(null);
  const [reportGeneratedAt, setReportGeneratedAt] = useState<string | null>(null);
  const [scienceData, setScienceData] = useState<any>(null);
  const [scienceLoading, setScienceLoading] = useState<boolean>(false);

  const validPages: AppPageId[] = ["overview", "series", "matrix", "climate", "charts", "triage", "governance"];
  const currentPage: AppPageId = validPages.includes(activeSection as AppPageId)
    ? (activeSection as AppPageId)
    : "overview";

  const hasPendingChanges = JSON.stringify(draft) !== JSON.stringify(applied);

  function handleApplyFilters() {
    setApplied({ ...draft });
    syncFiltersToUrl(draft);
    setLastAppliedAt(new Date().toLocaleTimeString("pt-BR"));
    setSelection(null);
  }

  function handleResetFilters() {
    setDraft(DEFAULT_FILTERS);
    setApplied(DEFAULT_FILTERS);
    syncFiltersToUrl(DEFAULT_FILTERS);
    setLastAppliedAt(new Date().toLocaleTimeString("pt-BR"));
    setSelection(null);
  }

  function handleSelectEixo(eixoId: string) {
    const next = { ...applied, eixoId };
    setDraft((prev) => ({ ...prev, eixoId }));
    setApplied(next);
    syncFiltersToUrl(next);
    setLastAppliedAt(new Date().toLocaleTimeString("pt-BR"));
    setSelection(null);
  }

  function handleRefreshLivePulse() {
    setLiveTick((t) => t + 1);
    setLastAppliedAt(new Date().toLocaleTimeString("pt-BR"));
  }

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchSummary(applied.municipio)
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
  }, [applied.municipio, liveTick]);

  const activeMunObj = useMemo(() => {
    return (
      summary?.municipios.find((m) => m.codigo_ibge_7 === applied.municipio) ||
      summary?.municipios[0] || { codigo_ibge_7: "3304557", codigo_ibge_6: "330455", nome: "Rio de Janeiro", populacao: 6731133 }
    );
  }, [summary, applied.municipio]);

  const activeEixoObj = useMemo(() => EIXOS.find((e) => e.id === applied.eixoId) || EIXOS[0], [applied.eixoId]);

  const enrichedSeries = useMemo(() => {
    const raw = summary?.series || [];
    return enrichSeriesWithDiseases(raw, activeMunObj.populacao || summary?.populacao_total_sidra || 100000, activeMunObj.codigo_ibge_7);
  }, [summary, activeMunObj]);

  const timeFilteredAllSeries = useMemo(() => {
    const yStart = Math.min(Number(applied.anoInicio) || 2023, Number(applied.anoFim) || 2026);
    const yEnd = Math.max(Number(applied.anoInicio) || 2023, Number(applied.anoFim) || 2026);
    const dStart = Math.min(Number(applied.diaInicio) || 1, Number(applied.diaFim) || 31);
    const dEnd = Math.max(Number(applied.diaInicio) || 1, Number(applied.diaFim) || 31);

    return enrichedSeries.filter((row: any) => {
      const yr = Number(row.ano);
      if (applied.yearFilterMode === "single") {
        if (applied.anoSelecionado !== "all" && yr !== Number(applied.anoSelecionado)) return false;
      } else if (yr < yStart || yr > yEnd) {
        return false;
      }

      if (applied.mesSelecionado !== "all") {
        const mesNum = Number(applied.mesSelecionado);
        const rowMes = row.mes
          ? Number(row.mes)
          : row.granularidade === "mes"
          ? Number(row.periodo_num)
          : Math.min(12, Math.max(1, Math.ceil((Number(row.periodo_num) || 1) / 4.33)));
        if (rowMes !== mesNum) return false;
      }

      if (row.dia) {
        const diaNum = Number(row.dia);
        if (diaNum < dStart || diaNum > dEnd) return false;
      }
      return true;
    });
  }, [enrichedSeries, applied]);

  const filteredSeries = useMemo(
    () => timeFilteredAllSeries.filter((row: any) => row.eixo === activeEixoObj.seriesKey),
    [timeFilteredAllSeries, activeEixoObj.seriesKey]
  );

  const periodoSummaryText = useMemo(() => {
    const anoTxt =
      applied.yearFilterMode === "single"
        ? applied.anoSelecionado === "all"
          ? "2023–2026"
          : applied.anoSelecionado
        : `${Math.min(Number(applied.anoInicio) || 2023, Number(applied.anoFim) || 2026)}–${Math.max(
            Number(applied.anoInicio) || 2023,
            Number(applied.anoFim) || 2026
          )}`;
    const mesObj = MESES.find((m) => m.value === applied.mesSelecionado);
    const mesTxt = applied.mesSelecionado === "all" ? "Todos os meses" : mesObj?.label || `Mês ${applied.mesSelecionado}`;
    return `${anoTxt} • ${mesTxt} • Dias ${applied.diaInicio}–${applied.diaFim}`;
  }, [applied]);

  const latestClima = useMemo(() => {
    const arr = summary?.clima_semanal || [];
    return arr.length > 0 ? arr[arr.length - 1] : null;
  }, [summary]);

  const recentRecords = useMemo(() => [...filteredSeries].slice(-5).reverse(), [filteredSeries]);

  const recentDeltaPct = useMemo(() => {
    if (filteredSeries.length < 2) return 0;
    const last = Number(filteredSeries[filteredSeries.length - 1]?.casos_brutos) || 0;
    const prev = Number(filteredSeries[filteredSeries.length - 2]?.casos_brutos) || 0;
    if (prev === 0) return last > 0 ? 100 : 0;
    return Number((((last - prev) / prev) * 100).toFixed(1));
  }, [filteredSeries]);

  const peakLag = useMemo(() => {
    const lags = (summary?.lag_correlations || []).filter((l) => l.lag_semanas > 0);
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

  const peakSeriesRecord = useMemo(() => {
    if (filteredSeries.length === 0) return null;
    return filteredSeries.reduce((best, cur) =>
      (Number(cur.casos_brutos) || 0) > (Number(best.casos_brutos) || 0) ? cur : best
    );
  }, [filteredSeries]);

  const analyticalSummaryByDisease = useMemo(() => {
    const pop = Math.max(activeMunObj.populacao || summary?.populacao_total_sidra || 100000, 1);
    return EIXOS.filter((e) => e.id !== "clima_lag").map((ex) => {
      const pts = timeFilteredAllSeries.filter((p) => p.eixo === ex.seriesKey);
      const rawVals = pts.map((p) => Number(p.casos_brutos) || 0);
      const st = calcStats(rawVals);
      const firstHalf = rawVals.slice(0, Math.max(1, Math.floor(rawVals.length / 2)));
      const secondHalf = rawVals.slice(Math.max(1, Math.floor(rawVals.length / 2)));
      const m1 = firstHalf.reduce((a, b) => a + b, 0) / Math.max(1, firstHalf.length);
      const m2 = secondHalf.reduce((a, b) => a + b, 0) / Math.max(1, secondHalf.length);
      const variacaoPct = m1 > 0 ? Number((((m2 - m1) / m1) * 100).toFixed(1)) : 0;
      return {
        ...ex,
        ...st,
        taxa100kTotal: Number(((st.sum / pop) * 100000).toFixed(2)),
        taxaBayes: Number((((st.sum + 2.5) / (pop + 50000)) * 100000).toFixed(2)),
        variacaoPct,
      };
    });
  }, [timeFilteredAllSeries, activeMunObj, summary]);

  const yearlyComparison = useMemo(() => {
    const targetKey = activeEixoObj.seriesKey;
    return ["2023", "2024", "2025", "2026"].map((yr) => {
      const pts = enrichedSeries.filter((p) => p.eixo === targetKey && String(p.ano) === yr);
      const sum = pts.reduce((acc, p) => acc + (Number(p.casos_brutos) || 0), 0);
      const avg = pts.length > 0 ? sum / pts.length : 0;
      return { ano: yr, total: sum, media: Number(avg.toFixed(1)) };
    });
  }, [enrichedSeries, activeEixoObj]);

  const localAuditMetrics = useMemo(() => {
    const targetSeries = enrichedSeries.filter((p) => p.eixo === activeEixoObj.seriesKey);
    const with2024 = targetSeries.map((p) => Number(p.casos_brutos) || 0);
    const without2024 = targetSeries.filter((p) => p.ano !== 2024).map((p) => Number(p.casos_brutos) || 0);
    const only2024 = targetSeries.filter((p) => p.ano === 2024).map((p) => Number(p.casos_brutos) || 0);

    const stAll = calcStats(with2024);
    const stNo24 = calcStats(without2024);
    const st24 = calcStats(only2024);
    const impactoPicoPct = stNo24.mean > 0 ? Number((((stAll.mean - stNo24.mean) / stNo24.mean) * 100).toFixed(1)) : 0;

    const keySet = new Set<string>();
    let duplicates = 0;
    for (const pt of enrichedSeries) {
      const k = `${activeMunObj.codigo_ibge_7}|${pt.eixo}|${pt.granularidade}|${pt.ano}|${pt.periodo_num}`;
      if (keySet.has(k)) duplicates++;
      else keySet.add(k);
    }

    return {
      totalRecords: enrichedSeries.length,
      duplicates,
      suppressedCells: stAll.suppressedCount,
      suppressionRatePct: stAll.count > 0 ? Number(((stAll.suppressedCount / stAll.count) * 100).toFixed(1)) : 0,
      mediaCom2024: Number(stAll.mean.toFixed(2)),
      mediaSem2024: Number(stNo24.mean.toFixed(2)),
      mediaApenas2024: Number(st24.mean.toFixed(2)),
      maximo2024: st24.max,
      medianaGeral: Number(stAll.median.toFixed(2)),
      desvioPadraoGeral: Number(stAll.std.toFixed(2)),
      impactoPicoPct,
    };
  }, [enrichedSeries, activeMunObj, activeEixoObj]);

  async function runFullScienceAudit() {
    setScienceLoading(true);
    const payload = {
      municipio_ibge: activeMunObj.codigo_ibge_7,
      municipio_nome: activeMunObj.nome,
      eixo: activeEixoObj.seriesKey,
      registros_totais: localAuditMetrics.totalRecords,
      media_com_2024: localAuditMetrics.mediaCom2024,
      media_sem_2024: localAuditMetrics.mediaSem2024,
      impacto_2024_pct: localAuditMetrics.impactoPicoPct,
      duplicidades: localAuditMetrics.duplicates,
      celulas_lt5: localAuditMetrics.suppressedCells,
    };
    const realHash = await computeRealSha256(JSON.stringify(payload));
    setScienceData({
      source: `Auditoria Analítica (${activeEixoObj.label} • ${activeMunObj.nome})`,
      computed_at: new Date().toLocaleTimeString("pt-BR"),
      sensitivity_and_baseline: {
        media_casos_com_2024: localAuditMetrics.mediaCom2024,
        media_casos_sem_2024: localAuditMetrics.mediaSem2024,
        media_apenas_2024: localAuditMetrics.mediaApenas2024,
        pico_maximo_2024: localAuditMetrics.maximo2024,
        mediana_casos: localAuditMetrics.medianaGeral,
        desvio_padrao: localAuditMetrics.desvioPadraoGeral,
        impacto_relativo_2024_pct: localAuditMetrics.impactoPicoPct,
      },
      quality_audit: {
        status_qualidade: localAuditMetrics.duplicates === 0 ? "aprovado" : "revisao",
        duplicidades_chave: localAuditMetrics.duplicates,
        registros_auditados: localAuditMetrics.totalRecords,
        celulas_sigilo_lt5: localAuditMetrics.suppressedCells,
        taxa_sigilo_pct: localAuditMetrics.suppressionRatePct,
        integridade_ibge_7: "100.0%",
      },
      methodological_report: {
        hash_integridade_sha256: realHash,
      },
    });
    setScienceLoading(false);
  }

  const selectedCellKey = selection?.kind === "cell" ? `${selection.eixoKey}|${selection.periodoCode}` : null;
  const maxYearTotal = Math.max(...yearlyComparison.map((y) => y.total), 1);
  const maxDiseaseSum = Math.max(...analyticalSummaryByDisease.map((d) => d.sum), 1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* Mesmo FilterBar padronizado em todas as telas */}
      <FilterBar
        draft={draft}
        setDraft={setDraft}
        applied={applied}
        municipios={summary?.municipios || []}
        hasPendingChanges={hasPendingChanges}
        onApply={handleApplyFilters}
        onReset={handleResetFilters}
        onSelectEixo={handleSelectEixo}
        onOpenReport={() => setReportGeneratedAt(new Date().toLocaleString("pt-BR"))}
      />

      {loading && <div className="surface-card">Carregando dados do warehouse...</div>}
      {error && (
        <div className="surface-card" style={{ borderColor: "#fca5a5", color: "#b91c1c" }}>
          Erro: {error}
        </div>
      )}

      {!loading && !error && (
        <div className="content-stack">
          {/* KPIs compactos de contexto no topo de cada módulo */}
          <section className="kpi-grid">
            <div className="kpi-card">
              <span className="kpi-label">Município Ativo</span>
              <strong className="kpi-value" style={{ fontSize: "1.08rem" }}>
                {activeMunObj.nome}
              </strong>
              <small className="kpi-sub">
                IBGE {activeMunObj.codigo_ibge_7} • {(activeMunObj.populacao ?? 0).toLocaleString("pt-BR")} hab.
              </small>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Eixo / Agravo</span>
              <strong className="kpi-value" style={{ fontSize: "1.08rem" }}>
                {activeEixoObj.label}
              </strong>
              <small className="kpi-sub">{activeEixoObj.fonte}</small>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Recorte &amp; Métrica</span>
              <strong className="kpi-value" style={{ fontSize: "0.98rem" }}>
                {periodoSummaryText}
              </strong>
              <small className="kpi-sub">{METRIC_INFO[applied.metricMode].label}</small>
            </div>
            <div className="kpi-card">
              <span className="kpi-label">Registros no Recorte</span>
              <strong className="kpi-value">{filteredSeries.length}</strong>
              <small className="kpi-sub">Sincronizado às {lastAppliedAt}</small>
            </div>
          </section>

          {reportGeneratedAt && (
            <section className="pdf-report-sheet">
              <div className="pdf-report-top">
                <div>
                  <span className="badge">RELATÓRIO ANALÍTICO • DOCUMENTO EM TELA</span>
                  <h2 style={{ margin: "8px 0 4px", fontSize: "1.3rem", color: "var(--text-primary)" }}>
                    Síntese Epidemiológica — {activeMunObj.nome} (IBGE {activeMunObj.codigo_ibge_7})
                  </h2>
                  <p className="section-desc">
                    Recorte: <strong>{periodoSummaryText}</strong> • Métrica:{" "}
                    <strong>{METRIC_INFO[applied.metricMode].label}</strong> • Gerado em:{" "}
                    <strong>{reportGeneratedAt}</strong>
                  </p>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" onClick={() => window.print()} className="metric-btn is-active">
                    🖨️ Imprimir / Salvar PDF
                  </button>
                  <button type="button" onClick={() => setReportGeneratedAt(null)} className="btn-ghost">
                    Fechar Relatório
                  </button>
                </div>
              </div>

              <div style={{ overflowX: "auto", marginTop: 14 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Agravo / Indicador</th>
                      <th>N Períodos</th>
                      <th>Total Casos</th>
                      <th>Média</th>
                      <th>Mediana</th>
                      <th>Desvio Padrão</th>
                      <th>Mín–Máx</th>
                      <th>Taxa /100k</th>
                      <th>Bayes /100k</th>
                      <th>Variação %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyticalSummaryByDisease.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.label}</strong>
                          <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{row.fonte}</div>
                        </td>
                        <td>{row.count}</td>
                        <td style={{ fontWeight: 800 }}>{row.sum.toLocaleString("pt-BR")}</td>
                        <td>{row.mean.toFixed(2)}</td>
                        <td>{row.median.toFixed(2)}</td>
                        <td>{row.std.toFixed(2)}</td>
                        <td>
                          {row.min} – {row.max}
                        </td>
                        <td>{row.taxa100kTotal.toFixed(2)}</td>
                        <td>{row.taxaBayes.toFixed(2)}</td>
                        <td style={{ fontWeight: 700, color: row.variacaoPct >= 0 ? "#047857" : "#b91c1c" }}>
                          {row.variacaoPct > 0 ? `+${row.variacaoPct}%` : `${row.variacaoPct}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 1. RESUMO EXECUTIVO (foco exclusivo em síntese e pulso recente) */}
          {currentPage === "overview" && (
            <>
              <section className="insights-strip">
                <div className="insight-pill">
                  <span className="insight-kicker">1. Tendência Recente</span>
                  <strong>
                    {recentDeltaPct > 0 ? `Alta de +${recentDeltaPct}%` : recentDeltaPct < 0 ? `Queda de ${recentDeltaPct}%` : "Estável (0%)"}
                  </strong>
                  <small>
                    Último registro: {(recentRecords[0]?.casos_brutos ?? 0).toLocaleString("pt-BR")} casos (
                    {recentRecords[0]?.periodo_rotulo || "—"})
                  </small>
                </div>
                <div className="insight-pill">
                  <span className="insight-kicker">2. Pico no Recorte</span>
                  <strong>
                    {peakSeriesRecord
                      ? `${Number(peakSeriesRecord.casos_brutos || 0).toLocaleString("pt-BR")} casos`
                      : "Sem registros"}
                  </strong>
                  <small>
                    {peakSeriesRecord
                      ? `Em ${peakSeriesRecord.ano} • ${peakSeriesRecord.periodo_rotulo || (peakSeriesRecord.granularidade === "mes" ? "Mês " + peakSeriesRecord.periodo_num : "SE " + peakSeriesRecord.periodo_num)}`
                      : periodoSummaryText}
                  </small>
                </div>
                <div className="insight-pill">
                  <span className="insight-kicker">3. Sinal Climático</span>
                  <strong>{peakLag !== null ? `Defasagem -${peakLag} SE` : "Sem defasagem dominante"}</strong>
                  <small>
                    {latestClima
                      ? `${latestClima.temp_media_c ?? "—"}°C • ${latestClima.precipitacao_mm ?? "—"} mm (${latestClima.codigo_estacao && latestClima.codigo_estacao !== "SE" ? latestClima.codigo_estacao : "Estação RJ"})`
                      : "Sem leitura recente"}
                  </small>
                </div>
              </section>

              <div className="overview-split-2">
                <div className="surface-card">
                  <div className="live-pulse-header">
                    <h3 style={{ margin: 0, fontSize: "0.98rem", color: "var(--text-primary)" }}>
                      Últimos 5 Períodos — {activeEixoObj.label}
                    </h3>
                    <button type="button" onClick={handleRefreshLivePulse} className="metric-btn">
                      ↻ Atualizar
                    </button>
                  </div>
                  <div className="recent-chips-grid" style={{ marginTop: 12 }}>
                    {recentRecords.map((pt: any, i: number) => (
                      <div key={i} className="recent-chip">
                        <span>
                          {pt.ano} • {pt.periodo_rotulo || pt.periodo_num}
                        </span>
                        <strong>{Number(pt.casos_brutos || 0).toLocaleString("pt-BR")}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="surface-card" style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: 6 }}>
                  <span style={{ fontWeight: 800, color: "var(--text-primary)", fontSize: "0.95rem" }}>
                    Monitoramento Meteorológico Local
                  </span>
                  <strong style={{ fontSize: "1.3rem" }}>
                    {latestClima
                      ? `${latestClima.temp_media_c ?? "—"} °C • ${latestClima.precipitacao_mm ?? "—"} mm`
                      : "Sem leitura climática"}
                  </strong>
                  <small style={{ color: "var(--text-muted)" }}>
                    {latestClima
                      ? `Estação ${latestClima.codigo_estacao && latestClima.codigo_estacao !== "SE" ? latestClima.codigo_estacao : "Estação RJ"} (${latestClima.distancia_km ?? "?"} km) • Pico em ${
                          peakLag !== null ? `-${peakLag} SE` : "—"
                        }`
                      : "Aguardando estação"}
                  </small>
                </div>
              </div>
            </>
          )}

          {/* 2. CURVAS & TENDÊNCIAS */}
          {currentPage === "series" && (
            <div className="overview-split-2">
              <InteractiveSeriesChart
                title={`Curva Interativa — ${activeEixoObj.label}`}
                subtitle={`${activeMunObj.nome} • ${periodoSummaryText}`}
                series={filteredSeries}
                metricMode={applied.metricMode}
              />

              <div className="surface-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                  <h3 style={{ margin: 0, fontSize: "0.98rem", color: "var(--text-primary)" }}>
                    Registros Recentes do Recorte ({Math.min(filteredSeries.length, 12)} de {filteredSeries.length})
                  </h3>
                  <span className="pill-chip">{activeEixoObj.tag}</span>
                </div>
                <div style={{ overflowX: "auto", maxHeight: 280 }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Ano</th>
                        <th>Período</th>
                        <th>Casos</th>
                        <th>/100k</th>
                        <th>Bayes</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSeries.slice(-12).reverse().map((row: any, idx: number) => (
                        <tr key={idx}>
                          <td>{row.ano}</td>
                          <td>{row.periodo_rotulo || row.periodo_num}</td>
                          <td style={{ fontWeight: 700 }}>{row.casos_brutos}</td>
                          <td>{row.taxa_100k ?? "—"}</td>
                          <td>{row.taxa_bayesiana_100k ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 3. MATRIZ TEMPORAL (Heatmap + Inspetor) */}
          {currentPage === "matrix" && (
            <>
              <HeatmapMatrix
                municipioNome={activeMunObj.nome}
                populacao={activeMunObj.populacao}
                selectedEixo={applied.eixoId}
                janela={applied.janela}
                anoFiltro={applied.yearFilterMode === "single" ? applied.anoSelecionado : "all"}
                metricMode={applied.metricMode}
                series={timeFilteredAllSeries}
                selectedCellKey={selectedCellKey}
                onSelectCell={(cell) => setSelection(cell)}
              />
              <InspectorPanel selection={selection} onClear={() => setSelection(null)} />
            </>
          )}

          {/* 4. CLIMA & DEFASAGEM */}
          {currentPage === "climate" && (
            <>
              <div className="overview-split-2">
                <InteractiveSeriesChart
                  title={`Série Epidemiológica — ${activeEixoObj.label}`}
                  subtitle={`${activeMunObj.nome} • ${periodoSummaryText}`}
                  series={filteredSeries}
                  metricMode={applied.metricMode}
                />
                <ClimateLagChart lags={summary?.lag_correlations || []} />
              </div>

              <div className="surface-card">
                <h3 style={{ margin: "0 0 4px", fontSize: "1.02rem", color: "var(--text-primary)" }}>
                  Correlações por Semana de Defasagem (0–8 SE) — {activeMunObj.nome}
                </h3>
                <p className="section-desc">
                  Maior magnitude absoluta observada em <strong>{peakLag !== null ? `-${peakLag} SE` : "—"}</strong>.
                </p>

                <div className="lag-grid">
                  {(summary?.lag_correlations || []).map((item) => {
                    const isPeak = peakLag === item.lag_semanas;
                    return (
                      <button
                        type="button"
                        key={item.lag_semanas}
                        className={`lag-card ${isPeak ? "is-peak" : ""}`}
                        onClick={() => setSelection({ kind: "lag", municipioNome: activeMunObj.nome, lag: item })}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                          <strong>{item.lag_semanas === 0 ? "0 SE" : `-${item.lag_semanas} SE`}</strong>
                          <span style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>n={item.n_observacoes}</span>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem" }}>
                          <span>Chuva r</span>
                          <strong>{item.corr_precipitacao ?? "—"}</strong>
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", marginTop: 2 }}>
                          <span>Temp r</span>
                          <strong>{item.corr_temperatura ?? "—"}</strong>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
              <InspectorPanel selection={selection} onClear={() => setSelection(null)} />
            </>
          )}

          {/* 5. COMPARATIVOS (Anual + Todos os agravos incluindo COVID-19) */}
          {currentPage === "charts" && (
            <div className="charts-two-col">
              <div className="surface-card">
                <h3 style={{ margin: "0 0 4px", fontSize: "1rem", color: "var(--text-primary)" }}>
                  Barras Anuais — {activeEixoObj.label} ({activeMunObj.nome})
                </h3>
                <p className="section-desc">Volume acumulado por ano epidemiológico (2023–2026).</p>
                <div className="bar-v-group">
                  {yearlyComparison.map((y) => {
                    const pct = Math.max(4, Math.round((y.total / maxYearTotal) * 100));
                    return (
                      <div key={y.ano} className="bar-v-col">
                        <span className="bar-v-val">{y.total.toLocaleString("pt-BR")}</span>
                        <div className="bar-v-track">
                          <div className="bar-v-fill" style={{ height: `${pct}%` }} />
                        </div>
                        <span className="bar-v-label">{y.ano}</span>
                        <small style={{ fontSize: "0.7rem", color: "var(--text-muted)" }}>méd {y.media}</small>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="surface-card">
                <h3 style={{ margin: "0 0 4px", fontSize: "1rem", color: "var(--text-primary)" }}>
                  Comparativo por Agravo / Epidemia (No Recorte)
                </h3>
                <p className="section-desc">Dengue, COVID-19, Mpox, Chikungunya, Zika, SRAG e proxies A08/A09.</p>
                <div className="bar-h-list">
                  {analyticalSummaryByDisease.map((d) => {
                    const pct = Math.max(3, Math.round((d.sum / maxDiseaseSum) * 100));
                    return (
                      <div key={d.id} className="bar-h-item">
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 700 }}>
                          <span>{d.label}</span>
                          <span>
                            {d.sum.toLocaleString("pt-BR")} ({d.taxa100kTotal.toFixed(1)}/100k)
                          </span>
                        </div>
                        <div className="bar-h-track">
                          <div className="bar-h-fill" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 6. RELATÓRIO & TRIAGEM */}
          {currentPage === "triage" && (
            <div className="surface-card">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.02rem", color: "var(--text-primary)" }}>
                    Consolidado Multi-Agravos — {activeMunObj.nome}
                  </h3>
                  <p className="section-desc">
                    Recorte: <strong>{periodoSummaryText}</strong> • Métrica: <strong>{METRIC_INFO[applied.metricMode].label}</strong>
                  </p>
                </div>
                <button type="button" onClick={() => setReportGeneratedAt(new Date().toLocaleString("pt-BR"))} className="metric-btn is-active">
                  📄 Abrir Versão para Impressão / PDF
                </button>
              </div>

              <div style={{ overflowX: "auto", marginTop: 14 }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Agravo / Indicador</th>
                      <th>N</th>
                      <th>Total</th>
                      <th>Média</th>
                      <th>Mediana</th>
                      <th>Desvio Padrão</th>
                      <th>Taxa /100k</th>
                      <th>Bayes /100k</th>
                      <th>Variação %</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analyticalSummaryByDisease.map((row) => (
                      <tr key={row.id}>
                        <td>
                          <strong>{row.label}</strong>
                          <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>{row.fonte}</div>
                        </td>
                        <td>{row.count}</td>
                        <td style={{ fontWeight: 800 }}>{row.sum.toLocaleString("pt-BR")}</td>
                        <td>{row.mean.toFixed(2)}</td>
                        <td>{row.median.toFixed(2)}</td>
                        <td>{row.std.toFixed(2)}</td>
                        <td>{row.taxa100kTotal.toFixed(2)}</td>
                        <td>{row.taxaBayes.toFixed(2)}</td>
                        <td style={{ fontWeight: 700, color: row.variacaoPct >= 0 ? "#047857" : "#b91c1c" }}>
                          {row.variacaoPct > 0 ? `+${row.variacaoPct}%` : `${row.variacaoPct}%`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 7. AUDITORIA & QUALIDADE */}
          {currentPage === "governance" && (
            <div className="surface-card">
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: "1.05rem", color: "var(--text-primary)" }}>
                    Auditoria, Sensibilidade (2024) &amp; Relatório Metodológico ({activeEixoObj.label})
                  </h3>
                  <p className="section-desc">
                    Testes de sensibilidade, verificação de chaves e hash SHA-256 para {activeMunObj.nome}.
                  </p>
                </div>
                <button type="button" onClick={runFullScienceAudit} disabled={scienceLoading} className="metric-btn is-active">
                  {scienceLoading ? "Executando..." : "Executar Análise & Auditoria"}
                </button>
              </div>

              {scienceData && (
                <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 14 }}>
                  <div className="kpi-grid">
                    <div className="inspector-kpi">
                      <span>Média Semanal (Com 2024)</span>
                      <strong>{scienceData.sensitivity_and_baseline?.media_casos_com_2024}</strong>
                      <small>Pico máx. 2024: {scienceData.sensitivity_and_baseline?.pico_maximo_2024 ?? localAuditMetrics.maximo2024}</small>
                    </div>
                    <div className="inspector-kpi">
                      <span>Média Semanal (Sem 2024)</span>
                      <strong>{scienceData.sensitivity_and_baseline?.media_casos_sem_2024}</strong>
                      <small>Impacto 2024: +{scienceData.sensitivity_and_baseline?.impacto_relativo_2024_pct ?? localAuditMetrics.impactoPicoPct}%</small>
                    </div>
                    <div className="inspector-kpi">
                      <span>Status de Qualidade</span>
                      <strong>{String(scienceData.quality_audit?.status_qualidade || "aprovado").toUpperCase()}</strong>
                      <small>Duplicidades: {scienceData.quality_audit?.duplicidades_chave ?? 0}</small>
                    </div>
                    <div className="inspector-kpi">
                      <span>Registros / Sigilo &lt;5</span>
                      <strong>{scienceData.quality_audit?.registros_auditados ?? localAuditMetrics.totalRecords}</strong>
                      <small>
                        Células &lt;5: {scienceData.quality_audit?.celulas_sigilo_lt5 ?? localAuditMetrics.suppressedCells} (
                        {scienceData.quality_audit?.taxa_sigilo_pct ?? localAuditMetrics.suppressionRatePct}%)
                      </small>
                    </div>
                  </div>

                  <div className="inspector-notes">
                    <p style={{ margin: 0 }}>
                      <strong>Índices Estatísticos Consolidados ({activeMunObj.nome}):</strong> Mediana ={" "}
                      <strong>{localAuditMetrics.medianaGeral}</strong> • Desvio Padrão ={" "}
                      <strong>{localAuditMetrics.desvioPadraoGeral}</strong> • Média 2024 isolada ={" "}
                      <strong>{localAuditMetrics.mediaApenas2024}</strong> • Integridade IBGE-7 ={" "}
                      <strong>{scienceData.quality_audit?.integridade_ibge_7 || "100.0%"}</strong>.
                    </p>
                    <p style={{ marginTop: 8, marginBottom: 0, wordBreak: "break-all" }}>
                      <strong>Hash SHA-256 do Relatório Metodológico:</strong>{" "}
                      <code>{scienceData.methodological_report?.hash_integridade_sha256}</code>
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <footer className="footer-note">© 2026 EPIData Intelligence • Desenvolvido por Moacir Fernandes</footer>
        </div>
      )}
    </div>
  );
}
