import type { MunicipioItem } from "../services/api";

interface HeroBannerProps {
  municipio: MunicipioItem;
}

export function HeroBanner({ municipio }: HeroBannerProps) {
  return (
    <section
      className="hero-banner"
      style={{
        backgroundImage: `linear-gradient(95deg, rgba(7, 13, 25, 0.94) 0%, rgba(11, 29, 58, 0.84) 55%, rgba(7, 17, 36, 0.65) 100%), url('/LayoutFrontPhoto.jpg')`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }}
    >
      <div>
        <span className="badge">Pesquisa & Vigilância Epidemiológica • Fiocruz (Proposta MVP)</span>
        <h1>Motor de Integração e Análise — Estado do Rio de Janeiro</h1>
        <p>
          Painel inicial conectado aos dados oficiais do IBGE (92 municípios e SIDRA) para
          vigilância de dengue e proxies de gastroenterite viral (CID-10 A08 e A09 separados),
          com rastreabilidade e limites metodológicos explícitos.
        </p>
      </div>

      <div className="hero-focus-card">
        <div className="kpi-label">Município em foco</div>
        <div className="kpi-value">{municipio.nome}</div>
        <div className="kpi-label">IBGE 7d: {municipio.codigo_ibge_7} | 6d: {municipio.codigo_ibge_6}</div>
      </div>
    </section>
  );
}
