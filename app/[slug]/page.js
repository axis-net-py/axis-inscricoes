import { notFound } from "next/navigation";
import { getEventBySlug } from "@/lib/db";
import PublicForm from "@/components/PublicForm";
import EventAside from "@/components/EventAside";
import AxisFooter from "@/components/AxisFooter";
export async function generateMetadata({ params }) {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  return e
    ? { title: `Inscripción — ${e.name}`, description: e.description }
    : { title: "Evento no encontrado" };
}
export default async function EventPage({ params }) {
  const { slug } = await params;
  const e = await getEventBySlug(slug);
  if (!e) notFound();
  const isLap19 = e.slug === "lap19";
  const isLap18 = e.slug === "lap18";
  const lap = isLap18 || isLap19 || e.slug.startsWith("lap");
  const editionText = isLap19 ? "19ª Edição" : isLap18 ? "18ª Edição" : (e.slug.match(/lap(\d+)/i) ? `${e.slug.match(/lap(\d+)/i)[1]}ª Edição` : "Método LAP");
  const dateText = isLap19
    ? { days: "23, 24 e 25", monthYear: "de novembro de 2026" }
    : { days: "16, 17 e 18", monthYear: "de setembro de 2026" };
  const configuredKeys = new Set(e.fields.map((f) => f.field_key));
  const event = {
    ...e,
    ...(lap ? { bank_name: "Banco Atlas", bank_holder_id: "CI 9501106" } : {}),
    fields: lap
      ? [
          ...e.fields,
          ...(!configuredKeys.has("personal_photo")
            ? [{ id: "personal-photo", field_key: "personal_photo", label_es: "Foto personal #euvou", label_pt: "Foto pessoal #euvou", help_text_es: "Foto para la campaña #euvou. JPG, PNG o WEBP hasta 10 MB.", help_text_pt: "Foto para a campanha #euvou. JPG, PNG ou WEBP até 10 MB." }]
            : []),
          ...(!configuredKeys.has("social_media_consent")
            ? [{ id: "social-consent", field_key: "social_media_consent", label_es: "Autorización de uso de imagen", label_pt: "Autorização de uso da imagem", help_text_es: "Autorizo el uso de mi foto en las redes sociales para divulgar la inmersión.", help_text_pt: "Autorizo o uso da minha foto nas redes sociais para divulgar a imersão." }]
            : []),
        ]
      : e.fields,
  };
  const mapUrl = lap
    ? "https://maps.app.goo.gl/rmewRTKDqBp9xcgM8?g_st=ic"
    : null;
  const logoSrc = lap
    ? (isLap19 ? "https://raw.githubusercontent.com/axis-net-py/metodolap19/main/logo.png" : "https://raw.githubusercontent.com/axis-net-py/metodolap18/main/logo.png")
    : null;
  return (
    <main className="event-page">
      <style>{`.hero-meta{margin-top:20px;display:grid;gap:12px}.hero-meta p{margin:0;color:#d8e0e9;font-size:14px}.hero-meta p strong{color:#fff}.hero-venue{display:flex;align-items:center;justify-content:center;gap:10px;text-decoration:none;color:#fff}.hero-venue>span:first-child{color:#d4af37;font-size:20px}.hero-venue strong,.hero-venue small{display:block}.hero-venue strong{font-size:14px}.hero-venue small{font-size:11px;color:#c6cfdb;font-weight:400}.lap-edition{display:inline-flex;align-items:center;gap:9px;margin-bottom:11px;color:#e6c85f;font-size:10px;font-weight:700;letter-spacing:2.7px;text-transform:uppercase}.lap-edition:before,.lap-edition:after{content:'';width:25px;height:1px;background:rgba(230,200,95,.65)}.map-link{display:inline-block;margin-top:7px;color:#9a7720;font-size:12px;font-weight:700;text-decoration:none}.form-toolbar h2:after{content:none!important}.form-toolbar h2 em{color:#d4af37;font-size:1.08em;margin-left:6px}@media(max-width:520px){.lap-title .title-light{font-size:clamp(25px,7.8vw,34px)}.lap-title em{font-size:clamp(39px,11.5vw,52px)}}@media(min-width:821px){.hero-meta{display:flex;align-items:center;gap:26px;margin-top:24px}.hero-meta p{font-size:17px}.hero-venue{justify-content:flex-start;border-left:1px solid rgba(212,175,55,.45);padding-left:24px}.hero-venue strong{font-size:16px}.hero-venue small{font-size:12px}.lap-edition{font-size:11px;letter-spacing:3.4px;margin-bottom:14px}}`}</style>
      <section className="event-hero">
        <div className="hero-glow" />
        <div className="event-wrap hero-inner">
          {lap && <img className="lap-logo" src={logoSrc} alt="Método LAP" />}
          <div className="hero-copy">
            {lap && <span className="lap-edition">{editionText}</span>}
            <span className="kicker gold">FORMULÁRIO OFICIAL</span>
            {lap ? (
              <h1 className="lap-title">
                <span className="title-light">Liderança em</span>
                <em>Alta Performance</em>
              </h1>
            ) : (
              <h1>{e.name}</h1>
            )}
            <div className="hero-meta">
              <p>
                <strong>{dateText.days}</strong> {dateText.monthYear}
              </p>
              <a
                className="hero-venue"
                href={mapUrl || "#"}
                target={mapUrl ? "_blank" : undefined}
                rel={mapUrl ? "noopener noreferrer" : undefined}
              >
                <span>⌖</span>
                <span>
                  <strong>{e.venue_name}</strong>
                  <small>
                    Saltos del Guairá, Paraguay · Ver no Google Maps
                  </small>
                </span>
              </a>
            </div>
          </div>
        </div>
      </section>
      <div className="event-wrap content-grid">
        <EventAside event={e} mapUrl={mapUrl} lap={lap} />
        <PublicForm event={event} />
      </div>
      <AxisFooter
        logoSrc={logoSrc}
        logoAlt={lap ? "Método LAP" : "Marca do evento"}
      />
    </main>
  );
}
