import { useEffect, useState } from "react";
import { AuthSession, LoginView } from "./components/LoginView";
import { AppPageId, AppSidebar } from "./components/AppSidebar";
import { DashboardPage } from "./pages/DashboardPage";

const SESSION_STORAGE_KEY = "epidata_auth_session_v1";
const SIDEBAR_COLLAPSED_KEY = "epidata_sidebar_collapsed_v1";

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [activePage, setActivePage] = useState<AppPageId>("overview");
  const [darkTheme, setDarkTheme] = useState<boolean>(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) setSession(JSON.parse(saved));
      const col = localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (col === "true") setSidebarCollapsed(true);
    } catch {
      // ignora erro de storage
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", darkTheme ? "dark" : "light");
  }, [darkTheme]);

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {
        // ignora erro
      }
      return next;
    });
  }

  function handleAuthenticated(nextSession: AuthSession) {
    setSession(nextSession);
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
    } catch {
      // ignora erro
    }
  }

  function handleLogout() {
    setSession(null);
    setActivePage("overview");
    try {
      sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignora erro
    }
  }

  if (!session) {
    return <LoginView onSuccess={handleAuthenticated} />;
  }

  const pageTitles: Record<AppPageId, string> = {
  overview: "Resumo Executivo",
  series: "Curvas & Tendências",
  matrix: "Matriz Temporal",
  climate: "Clima & Defasagem",
  charts: "Comparativos",
  triage: "Relatório & Triagem",
  governance: "Auditoria & Qualidade",
};

  return (
    <div className="app-shell">
      <AppSidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={toggleSidebar}
        username={session.username}
        role={session.role}
        onLogout={handleLogout}
      />

      <div className="main-column">
        <header className="top-header">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              type="button"
              onClick={toggleSidebar}
              className="metric-btn"
              title="Alternar barra lateral"
            >
              {sidebarCollapsed ? "☰ Expandir Menu" : "◧ Recolher Menu"}
            </button>
            <div>
              <div className="top-header-title">{pageTitles[activePage]}</div>
              <div className="top-header-sub">EPIData Intelligence • Estado do Rio de Janeiro</div>
            </div>
          </div>

          <div className="top-header-actions">
            <span className="pill-chip">92 Municípios • RJ</span>
            <button
              type="button"
              onClick={() => setDarkTheme((prev) => !prev)}
              className="metric-btn"
            >
              {darkTheme ? "☀️ Tema Claro" : "🌙 Tema Escuro"}
            </button>
          </div>
        </header>

        <main className="page-container">
          <DashboardPage
            activeSection={activePage}
            authToken={session.token}
            darkTheme={darkTheme}
          />
        </main>
      </div>
    </div>
  );
}
