import React, { useState } from "react";

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (session: { username: string; role: string; token: string }) => void;
}

const API_BASE = (import.meta.env.VITE_API_URL || "https://epidata-intelligence-api.onrender.com").trim().replace(/\/+$/, "");

export const LoginModal: React.FC<LoginModalProps> = ({ open, onClose, onAuthenticated }) => {
  const [username, setUsername] = useState("AdminMoa");
  const [password, setPassword] = useState("Moamoamoa123@");
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const base = API_BASE || "http://127.0.0.1:8000";
      const res = await fetch(`${base}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username,
          password,
          mfa_code: mfaCode.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.detail || "Falha na autenticação.");
      } else {
        onAuthenticated({
          username: data.username,
          role: data.role,
          token: data.access_token,
        });
        onClose();
      }
    } catch {
      setError("Não foi possível conectar ao back-end de autenticação em 127.0.0.1:8000.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0, 0, 0, 0.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
        padding: 16,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          background: "#0f172a",
          color: "#f8fafc",
          border: "1px solid rgba(148, 163, 184, 0.25)",
          borderRadius: 12,
          padding: 24,
          boxShadow: "0 20px 50px rgba(0,0,0,0.5)",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h2 style={{ margin: 0, fontSize: "1.15rem" }}>Acesso Restrito • EPIData</h2>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "transparent", color: "#94a3b8", border: "none", cursor: "pointer", fontSize: 18 }}
          >
            ✕
          </button>
        </div>
        <p style={{ margin: "0 0 16px", fontSize: "0.85rem", color: "#94a3b8" }}>
          Autenticação RBAC com hash bcrypt/Argon2 no back-end.
        </p>
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ fontSize: "0.82rem" }}>
            Usuário
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              style={{
                width: "100%",
                marginTop: 4,
                padding: "9px 11px",
                borderRadius: 8,
                border: "1px solid #334155",
                background: "#1e293b",
                color: "#f8fafc",
              }}
            />
          </label>
          <label style={{ fontSize: "0.82rem" }}>
            Senha
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={{
                width: "100%",
                marginTop: 4,
                padding: "9px 11px",
                borderRadius: 8,
                border: "1px solid #334155",
                background: "#1e293b",
                color: "#f8fafc",
              }}
            />
          </label>
          <label style={{ fontSize: "0.82rem" }}>
            Código MFA (opcional se não ativado)
            <input
              type="text"
              value={mfaCode}
              onChange={(e) => setMfaCode(e.target.value)}
              placeholder="000000"
              style={{
                width: "100%",
                marginTop: 4,
                padding: "9px 11px",
                borderRadius: 8,
                border: "1px solid #334155",
                background: "#1e293b",
                color: "#f8fafc",
              }}
            />
          </label>
          {error && (
            <div style={{ color: "#fca5a5", background: "rgba(220,38,38,0.15)", padding: 8, borderRadius: 8, fontSize: "0.82rem" }}>
              {error}
            </div>
          )}
          <button
            type="submit"
            disabled={loading}
            style={{
              marginTop: 4,
              padding: "10px 14px",
              borderRadius: 8,
              border: "none",
              background: "#0ea5e9",
              color: "#ffffff",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {loading ? "Validando..." : "Entrar com RBAC"}
          </button>
        </form>
      </div>
    </div>
  );
};
