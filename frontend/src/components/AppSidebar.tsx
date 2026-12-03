export type AppPageId =
  | "overview"
  | "series"
  | "matrix"
  | "climate"
  | "charts"
  | "triage"
  | "governance";

interface AppSidebarProps {
  activePage: AppPageId | string;
  onSelectPage: (page: AppPageId) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  username?: string;
  role?: string;
  onLogout?: () => void;
}

const SECTIONS: Array<{
  title: string;
  items: Array<{ id: AppPageId; icon: string; label: string; help: string }>;
}> = [
  {
    title: "Acompanhar Casos",
    items: [
      { id: "overview", icon: "📊", label: "Visão Geral", help: "Resumo dos números principais e últimos registros" },
      { id: "series", icon: "📈", label: "Evolução no Tempo", help: "Gráfico de linha semana a semana e tabela" },
      { id: "matrix", icon: "🗓️", label: "Calendário de Calor", help: "Comparação visual por semana e mês do ano" },
    ],
  },
  {
    title: "Entender Causas",
    items: [
      { id: "climate", icon: "🌦️", label: "Chuva e Temperatura", help: "Como o clima afeta os casos nas semanas seguintes" },
      { id: "charts", icon: "⚖️", label: "Comparar Doenças", help: "Diferença entre anos e entre cada agravo" },
    ],
  },
  {
    title: "Relatórios e Dados",
    items: [
      { id: "triage", icon: "📄", label: "Gerar Relatório", help: "Tabela completa pronta para imprimir ou salvar PDF" },
      { id: "governance", icon: "🛡️", label: "Conferência de Dados", help: "Auditoria de qualidade e proteção de privacidade" },
    ],
  },
];

export function AppSidebar({
  activePage,
  onSelectPage,
  collapsed = false,
  username,
  role,
  onLogout,
}: AppSidebarProps) {
  return (
    <aside className={`app-sidebar ${collapsed ? "is-collapsed" : ""}`}>
      <div className="sidebar-brand-box">
        <img src="/favicon.svg?v=2" alt="EPIData" width={28} height={28} />
        {!collapsed && (
          <div className="sidebar-brand-info">
            <strong>EPIData Saúde</strong>
            <span>Painel Epidemiológico • RJ</span>
          </div>
        )}
      </div>

      <nav className="sidebar-nav-sections">
        {SECTIONS.map((sec, sIdx) => (
          <div key={sec.title} className="sidebar-section">
            {!collapsed ? (
              <div className="sidebar-section-label">{sec.title}</div>
            ) : (
              sIdx > 0 && <div className="sidebar-section-divider" />
            )}

            <div className="sidebar-section-list">
              {sec.items.map((item) => {
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectPage(item.id)}
                    title={`${item.label} — ${item.help}`}
                    className={`sidebar-link ${isActive ? "is-active" : ""}`}
                  >
                    <span className="sidebar-link-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    {!collapsed && (
                      <span className="sidebar-link-text">
                        <strong>{item.label}</strong>
                        <small>{item.help}</small>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {(username || onLogout) && (
        <div className="sidebar-bottom-box">
          {!collapsed && username && (
            <div className="sidebar-user-line">
              <span>Usuário:</span> <strong>{username}</strong>
              {role ? ` (${role})` : ""}
            </div>
          )}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title="Sair do sistema"
              className="btn-ghost"
              style={{ width: "100%", padding: "7px 8px", justifyContent: "center" }}
            >
              {collapsed ? "🚪" : "Sair do Painel"}
            </button>
          )}
        </div>
      )}
    </aside>
  );
}
