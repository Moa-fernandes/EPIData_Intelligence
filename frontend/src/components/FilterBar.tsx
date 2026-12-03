import { useState, type Dispatch, type SetStateAction } from "react";
import { getExportUrl, type MunicipioItem } from "../services/api";
import { EIXOS, MESES, METRIC_INFO, type FilterState } from "../utils/epidemiology";

interface FilterBarProps {
  draft: FilterState;
  setDraft: Dispatch<SetStateAction<FilterState>>;
  applied: FilterState;
  municipios: MunicipioItem[];
  hasPendingChanges: boolean;
  onApply: () => void;
  onReset: () => void;
  onSelectEixo: (eixoId: string) => void;
  onOpenReport: () => void;
}

export function FilterBar({
  draft,
  setDraft,
  applied,
  municipios,
  hasPendingChanges,
  onApply,
  onReset,
  onSelectEixo,
  onOpenReport,
}: FilterBarProps) {
  const [search, setSearch] = useState("");
  const [hoveredMetric, setHoveredMetric] = useState<"casos" | "taxa" | "bayes" | null>(null);

  const filteredMunicipios = search.trim()
    ? municipios.filter(
        (m) => m.nome.toLowerCase().includes(search.trim().toLowerCase()) || m.codigo_ibge_7.includes(search.trim())
      )
    : municipios;

  const activeEixo = EIXOS.find((e) => e.id === applied.eixoId) || EIXOS[0];

  return (
    <>
      <section className="filter-card">
        <div className="filter-row">
          <div className="filter-group">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar município ou IBGE..."
              className="control-input"
              style={{ minWidth: 185 }}
            />
            <select
              value={draft.municipio}
              onChange={(e) => setDraft((prev) => ({ ...prev, municipio: e.target.value }))}
              className="control-select"
              style={{ fontWeight: 700 }}
            >
              {(filteredMunicipios.length > 0 ? filteredMunicipios : municipios).map((m) => (
                <option key={m.codigo_ibge_7} value={m.codigo_ibge_7}>
                  {m.nome} ({m.codigo_ibge_7})
                </option>
              ))}
            </select>
            <select
              value={draft.janela}
              onChange={(e) => setDraft((prev) => ({ ...prev, janela: e.target.value }))}
              className="control-select"
            >
              <option value="7d">Janela 7d</option>
              <option value="28d">Janela 28d</option>
              <option value="90d">Janela 90d</option>
            </select>
          </div>

          <div className="filter-group">
            <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-muted)" }}>Métrica:</span>
            {(["casos", "taxa", "bayes"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onMouseEnter={() => setHoveredMetric(mode)}
                onMouseLeave={() => setHoveredMetric((prev) => (prev === mode ? null : prev))}
                onClick={() => setDraft((prev) => ({ ...prev, metricMode: mode }))}
                className={`metric-btn ${draft.metricMode === mode ? "is-active" : ""}`}
              >
                {METRIC_INFO[mode].label}
              </button>
            ))}
          </div>
        </div>

        {hoveredMetric && (
          <div className="metric-popover">
            <strong>{METRIC_INFO[hoveredMetric].label}:</strong> {METRIC_INFO[hoveredMetric].description}
          </div>
        )}

        <div className="filter-row" style={{ paddingTop: 10, borderTop: "1px solid var(--border-color)", justifyContent: "space-between" }}>
          <div className="filter-group">
            <select
              value={draft.mesSelecionado}
              onChange={(e) => setDraft((prev) => ({ ...prev, mesSelecionado: e.target.value }))}
              className="control-select"
            >
              {MESES.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>

            <div className="filter-group">
              <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)" }}>De dia:</span>
              <input
                type="number"
                min={1}
                max={31}
                value={draft.diaInicio}
                onChange={(e) => setDraft((prev) => ({ ...prev, diaInicio: e.target.value }))}
                className="control-num"
              />
              <span style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)" }}>até dia:</span>
              <input
                type="number"
                min={1}
                max={31}
                value={draft.diaFim}
                onChange={(e) => setDraft((prev) => ({ ...prev, diaFim: e.target.value }))}
                className="control-num"
              />
            </div>

            <div className="filter-group">
              <select
                value={draft.yearFilterMode}
                onChange={(e) => setDraft((prev) => ({ ...prev, yearFilterMode: e.target.value as "single" | "range" }))}
                className="control-select"
                style={{ fontWeight: 700 }}
              >
                <option value="single">Ano específico / Todos</option>
                <option value="range">Range de anos</option>
              </select>

              {draft.yearFilterMode === "single" ? (
                <select
                  value={draft.anoSelecionado}
                  onChange={(e) => setDraft((prev) => ({ ...prev, anoSelecionado: e.target.value }))}
                  className="control-select"
                >
                  <option value="all">2023–2026 (Todos)</option>
                  <option value="2023">2023</option>
                  <option value="2024">2024</option>
                  <option value="2025">2025</option>
                  <option value="2026">2026</option>
                </select>
              ) : (
                <>
                  <input
                    type="number"
                    min={2022}
                    max={2026}
                    value={draft.anoInicio}
                    onChange={(e) => setDraft((prev) => ({ ...prev, anoInicio: e.target.value }))}
                    className="control-num"
                    style={{ width: 74 }}
                  />
                  <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>a</span>
                  <input
                    type="number"
                    min={2022}
                    max={2026}
                    value={draft.anoFim}
                    onChange={(e) => setDraft((prev) => ({ ...prev, anoFim: e.target.value }))}
                    className="control-num"
                    style={{ width: 74 }}
                  />
                </>
              )}
            </div>

            <button type="button" onClick={onApply} className="apply-btn">
              ✓ Aplicar
            </button>
            <button type="button" onClick={onReset} className="btn-ghost" title="Restaurar filtros padrão">
              Limpar
            </button>
            {hasPendingChanges && <span className="pending-badge">Pendente</span>}
          </div>

          <button type="button" onClick={onOpenReport} className="metric-btn">
            📄 Relatório em Tela
          </button>
        </div>
      </section>

      <section className="eixo-strip">
        <div className="eixo-strip-header">
          <span className="sub-rail-title" style={{ marginBottom: 0 }}>
            Agravo / Eixo Temático ({activeEixo.label})
          </span>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <a className="export-link is-primary" href={getExportUrl(applied.municipio, "csv")} download>
              CSV (&lt;5 oculto)
            </a>
            <a className="export-link" href={getExportUrl(applied.municipio, "json")} target="_blank" rel="noreferrer">
              JSON
            </a>
          </div>
        </div>

        <div className="eixo-pills-row">
          {EIXOS.map((ex) => (
            <button
              type="button"
              key={ex.id}
              onClick={() => onSelectEixo(ex.id)}
              className={`eixo-pill-btn ${applied.eixoId === ex.id ? "is-active" : ""}`}
            >
              <strong>{ex.label}</strong>
              <span>{ex.tag}</span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
