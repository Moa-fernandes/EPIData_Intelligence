import type { MunicipioItem } from "../services/api";

export type PageView = "overview" | "charts" | "tables" | "climate";
export type ThemeMode = "dark" | "light";

interface TopBarProps {
  municipios: MunicipioItem[];
  selectedMunicipio: string;
  onSelectMunicipio: (code: string) => void;
  janela: string;
  onSelectJanela: (j: string) => void;
  anoFiltro: string;
  onSelectAno: (a: string) => void;
  metricMode: "casos" | "taxa" | "bayes";
  onSelectMetricMode: (m: "casos" | "taxa" | "bayes") => void;
  activeView: PageView;
  onSelectView: (view: PageView) => void;
  search: string;
  onSearchChange: (q: string) => void;
  themeMode: ThemeMode;
  onToggleTheme: () => void;
}

export function TopBar({
  municipios,
  selectedMunicipio,
  onSelectMunicipio,
  janela,
  onSelectJanela,
  anoFiltro,
  onSelectAno,
  metricMode,
  onSelectMetricMode,
  activeView,
  onSelectView,
  search,
  onSearchChange,
  themeMode,
  onToggleTheme,
}: TopBarProps) {
  return (
    <header className="hdr-stack">
      {/* Faixa 1: Marca, navegação entre páginas e tema */}
      <div className="hdr-bar hdr-bar-1">
        <div className="hdr-brand">
          <span className="hdr-dot" />
          <span className="hdr-title">EPIData Intelligence</span>
          <span className="hdr-chip">RJ • 92 Municípios</span>
        </div>

        <nav className="hdr-nav" aria-label="Páginas do projeto">
          <button
            type="button"
            className={`hdr-nav-btn ${activeView === "overview" ? "is-active" : ""}`}
            onClick={() => onSelectView("overview")}
          >
            Visão Geral
          </button>
          <button
            type="button"
            className={`hdr-nav-btn ${activeView === "charts" ? "is-active" : ""}`}
            onClick={() => onSelectView("charts")}
          >
            Gráficos & Curvas
          </button>
          <button
            type="button"
            className={`hdr-nav-btn ${activeView === "tables" ? "is-active" : ""}`}
            onClick={() => onSelectView("tables")}
          >
            Dados & Matrizes
          </button>
          <button
            type="button"
            className={`hdr-nav-btn ${activeView === "climate" ? "is-active" : ""}`}
            onClick={() => onSelectView("climate")}
          >
            Clima (0–8 SE)
          </button>
        </nav>

        <button
          type="button"
          className="hdr-theme-btn"
          onClick={onToggleTheme}
          aria-label="Alternar tema claro ou escuro"
        >
          {themeMode === "dark" ? "☀ Modo Claro" : "☾ Modo Escuro"}
        </button>
      </div>

      {/* Faixa 2: Território, ano, janela e busca */}
      <div className="hdr-bar hdr-bar-2">
        <span className="hdr-label">Território & Período</span>
        <div className="hdr-group">
          <select
            className="hdr-ctrl hdr-select-mun"
            aria-label="Selecionar município"
            value={selectedMunicipio}
            onChange={(e) => onSelectMunicipio(e.target.value)}
          >
            {municipios.map((m) => (
              <option key={m.codigo_ibge_7} value={m.codigo_ibge_7}>
                {m.nome} — RJ ({m.codigo_ibge_7})
              </option>
            ))}
          </select>

          <select
            className="hdr-ctrl"
            aria-label="Selecionar ano"
            value={anoFiltro}
            onChange={(e) => onSelectAno(e.target.value)}
          >
            <option value="all">Todos os anos (2023–2026)</option>
            <option value="2026">Ano 2026 (Vigente)</option>
            <option value="2025">Ano 2025</option>
            <option value="2024">Ano 2024</option>
            <option value="2023">Ano 2023</option>
          </select>

          <select
            className="hdr-ctrl"
            aria-label="Selecionar janela"
            value={janela}
            onChange={(e) => onSelectJanela(e.target.value)}
          >
            <option value="14d">4 Períodos (Curto)</option>
            <option value="28d">8 Períodos (Médio)</option>
            <option value="90d">12 Períodos (Amplo)</option>
          </select>

          <input
            type="search"
            className="hdr-ctrl hdr-search"
            placeholder="Buscar município ou IBGE..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </div>
      </div>

      {/* Faixa 3: Modo analítico de métrica */}
      <div className="hdr-bar hdr-bar-3">
        <span className="hdr-label">Métrica Analítica</span>
        <div className="hdr-metric-group" role="group" aria-label="Modo de métrica">
          <button
            type="button"
            className={`hdr-metric-btn ${metricMode === "casos" ? "is-active" : ""}`}
            onClick={() => onSelectMetricMode("casos")}
          >
            Casos Brutos
          </button>
          <button
            type="button"
            className={`hdr-metric-btn ${metricMode === "taxa" ? "is-active" : ""}`}
            onClick={() => onSelectMetricMode("taxa")}
          >
            Taxa / 100k hab.
          </button>
          <button
            type="button"
            className={`hdr-metric-btn ${metricMode === "bayes" ? "is-active" : ""}`}
            onClick={() => onSelectMetricMode("bayes")}
          >
            Bayesiana Empírica
          </button>
        </div>
        <span className="hdr-hint">
          {metricMode === "bayes"
            ? "Suavização populacional ativa para estabilizar municípios pequenos"
            : metricMode === "taxa"
            ? "Taxa bruta por 100.000 habitantes"
            : "Contagem observada (sigilo <5 na exportação)"}
        </span>
      </div>
    </header>
  );
}
