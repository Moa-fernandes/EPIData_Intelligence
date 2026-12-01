export interface MunicipioItem {
  codigo_ibge_7: string;
  codigo_ibge_6: string;
  nome: string;
  populacao?: number;
}

export interface SeriesPoint {
  eixo: string;
  granularidade: "se" | "mes" | string;
  ano: number;
  periodo_num: number;
  periodo_rotulo?: string;
  data_referencia?: string;
  casos_brutos: number;
  taxa_100k: number | null;
  taxa_bayesiana_100k?: number | null;
}

export interface ClimaSemanaItem {
  codigo_estacao: string;
  distancia_km: number | null;
  ano: number;
  semana_epi: number;
  precipitacao_mm: number | null;
  temp_media_c: number | null;
  umidade_media_pct: number | null;
  dias_validos: number;
}

export interface LagCorrelationItem {
  lag_semanas: number;
  corr_precipitacao: number | null;
  p_valor_precipitacao?: number | null;
  ic95_precipitacao?: [number, number] | null;
  corr_temperatura: number | null;
  p_valor_temperatura?: number | null;
  ic95_temperatura?: [number, number] | null;
  n_observacoes: number;
  amostra_reduzida?: boolean;
}

export interface SummaryResponse {
  project: string;
  uf: string;
  total_municipios: number;
  populacao_total_sidra: number;
  periodo_sidra: string;
  selected_municipio?: string;
  municipios: MunicipioItem[];
  series?: SeriesPoint[];
  clima_semanal?: ClimaSemanaItem[];
  lag_correlations?: LagCorrelationItem[];
  limitations: string[];
}

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

async function fetchStaticMunicipio(municipio: string): Promise<SummaryResponse> {
  const cleanCode = municipio.replace(/\D/g, "") || "3304557";
  const staticUrl = `/data/by_municipio/${cleanCode}.json`;
  let res = await fetch(staticUrl);
  if (!res.ok) {
    res = await fetch("/data/by_municipio/3304557.json");
  }
  if (!res.ok) {
    throw new Error(`Falha ao carregar dados estáticos (${res.status})`);
  }
  const text = await res.text();
  if (text.trim().startsWith("<!")) {
    throw new Error("Arquivos JSON dos municípios não encontrados em public/data.");
  }
  return JSON.parse(text) as SummaryResponse;
}

export async function fetchSummary(municipio = "3304557"): Promise<SummaryResponse> {
  const base = API_BASE || window.location.origin;
  const url = new URL(`${base}/api/v1/summary`);
  url.searchParams.set("municipio", municipio);

  try {
    const res = await fetch(url.toString());
    const contentType = res.headers.get("content-type") || "";
    const raw = await res.text();

    if (res.ok && contentType.includes("application/json") && !raw.trim().startsWith("<!")) {
      return JSON.parse(raw) as SummaryResponse;
    }
    return await fetchStaticMunicipio(municipio);
  } catch {
    return await fetchStaticMunicipio(municipio);
  }
}

export function getExportUrl(municipio: string, fmt: "csv" | "json" = "csv"): string {
  if (API_BASE) {
    const url = new URL(`${API_BASE}/api/v1/export`);
    url.searchParams.set("municipio", municipio);
    url.searchParams.set("fmt", fmt);
    return url.toString();
  }
  return `/data/by_municipio/${municipio.replace(/\D/g, "") || "3304557"}.json`;
}
