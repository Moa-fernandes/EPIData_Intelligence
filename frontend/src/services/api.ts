export interface MunicipioItem {
  codigo_ibge_7: string;
  codigo_ibge_6: string;
  nome: string;
  populacao?: number;
}

export interface SeriesPoint {
  eixo: string;
  granularidade: string;
  ano: number;
  periodo_num: number;
  periodo_rotulo?: string;
  data_referencia?: string;
  mes?: number;
  dia?: number;
  casos_brutos: number;
  taxa_100k: number | null;
  taxa_bayesiana_100k?: number | null;
}

export interface ClimaSemanalItem {
  codigo_estacao?: string;
  distancia_km?: number | string;
  temp_media_c?: number | null;
  precipitacao_mm?: number | null;
}

export interface LagCorrelationItem {
  lag_semanas: number;
  n_observacoes: number;
  corr_precipitacao: number | null;
  corr_temperatura: number | null;
  p_valor_precipitacao?: number | null;
  p_valor_temperatura?: number | null;
  ic95_precipitacao?: [number, number] | number[] | null;
  ic95_temperatura?: [number, number] | number[] | null;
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
  clima_semanal?: ClimaSemanalItem[];
  lag_correlations?: LagCorrelationItem[];
  limitations: string[];
}

const DEFAULT_PROD_API = "https://epidata-intelligence-api.onrender.com";
const ENV_API_BASE = String(import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
const RAW_API_BASE = ENV_API_BASE || DEFAULT_PROD_API;

function buildApiUrl(path: string, params?: Record<string, string>): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const normalizedBase = RAW_API_BASE.startsWith("http")
    ? RAW_API_BASE
    : `https://${RAW_API_BASE.replace(/^\/+/, "")}`;
  const fullStr = `${normalizedBase}${cleanPath}`;
  try {
    const url = new URL(fullStr);
    if (params) {
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    }
    return url.toString();
  } catch {
    const query = params ? new URLSearchParams(params).toString() : "";
    return query ? `${fullStr}?${query}` : fullStr;
  }
}

export function getExportUrl(municipio = "3304557", format: "csv" | "json" = "csv"): string {
  return buildApiUrl("/api/v1/export", { municipio, format });
}

function buildDemoFallback(municipio: string): SummaryResponse {
  const municipios: MunicipioItem[] = [
    { codigo_ibge_7: "3304557", codigo_ibge_6: "330455", nome: "Rio de Janeiro", populacao: 6731133 },
    { codigo_ibge_7: "3303302", codigo_ibge_6: "330330", nome: "Niterói", populacao: 516981 },
    { codigo_ibge_7: "3301702", codigo_ibge_6: "330170", nome: "Duque de Caxias", populacao: 924624 },
  ];
  const selected = municipios.find((m) => m.codigo_ibge_7 === municipio) || municipios[0];
  const pop = selected.populacao || 100000;

  const series: SeriesPoint[] = [];
  for (const ano of [2023, 2024, 2025, 2026]) {
    const maxSe = ano === 2026 ? 44 : 52;
    for (let se = 1; se <= maxSe; se += 2) {
      const peakBoost = ano === 2024 && se >= 8 && se <= 22 ? 6.5 : 1.0;
      const wave = Math.max(0, Math.round(((Math.sin(se * 0.25) + 1.1) * 18 * (pop / 6731133)) * peakBoost));
      series.push({
        eixo: "dengue_sinan",
        granularidade: "se",
        ano,
        periodo_num: se,
        periodo_rotulo: `SE ${String(se).padStart(2, "0")}`,
        casos_brutos: wave,
        taxa_100k: Number(((wave / pop) * 100000).toFixed(2)),
        taxa_bayesiana_100k: Number((((wave + 2.5) / (pop + 50000)) * 100000).toFixed(2)),
      });
    }
  }

  return {
    project: "EPIData Intelligence",
    uf: "RJ",
    total_municipios: 92,
    populacao_total_sidra: 17264943,
    periodo_sidra: "Censo/SIDRA",
    selected_municipio: selected.codigo_ibge_7,
    municipios,
    series,
    clima_semanal: [
      { codigo_estacao: "A652 (RJ)", distancia_km: 6.4, temp_media_c: 26.8, precipitacao_mm: 18.2 },
    ],
    lag_correlations: Array.from({ length: 9 }, (_, lag) => {
      const rPrec = Number((Math.cos(lag * 0.4) * 0.42).toFixed(2));
      const rTemp = Number((Math.sin(lag * 0.35) * 0.51).toFixed(2));
      return {
        lag_semanas: lag,
        n_observacoes: 48,
        corr_precipitacao: rPrec,
        corr_temperatura: rTemp,
        p_valor_precipitacao: 0.012,
        p_valor_temperatura: 0.004,
        ic95_precipitacao: [Number((rPrec - 0.18).toFixed(2)), Number((rPrec + 0.18).toFixed(2))],
        ic95_temperatura: [Number((rTemp - 0.16).toFixed(2)), Number((rTemp + 0.16).toFixed(2))],
        amostra_reduzida: false,
      };
    }),
    limitations: ["Modo contingência local/offline ativo quando o backend não está acessível."],
  };
}

export async function fetchSummary(municipio = "3304557"): Promise<SummaryResponse> {
  try {
    const res = await fetch(buildApiUrl("/api/v1/summary", { municipio }));
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } catch {
    return buildDemoFallback(municipio);
  }
}
