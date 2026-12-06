// pages/bedrift/[slug].jsx
import Head from 'next/head';
import { useRouter } from 'next/router';
import Layout from '../../components/Layout';
import BedriftKort from '../../components/BedriftKort';
import Annonse from '../../components/Annonse';
import AnnonseBww from '../../components/AnnonseBww';
import AnnonseToolsinvent from '../../components/AnnonseToolsinvent';
import AnnonseGuleholmen from '../../components/AnnonseGuleholmen';
import { getBedriftBySlug, getRelaterteBedrifter, getNaeringByKode, getAlleBedriftSlugs, getBedrifterForKontekst } from '../../lib/db';
import { lagKontekst } from '../../lib/bedriftKontekst';
import { getAnnonsorForBransje } from '../../lib/annonsorer';
import styles from '../../styles/Bedrift.module.css';
import { genererBeskrivelse, genererBedriftFaq } from '../../lib/genererBeskrivelse';
import { safeJsonLd } from '../../lib/jsonLd';
import { sporHendelse } from '../../lib/gtag';
import { sporInternHendelse } from '../../lib/internAnalytics';
import Kart from '../../components/Kart';
import { Globe, Check, Hourglass, Star, Phone, Mail } from 'lucide-react';
import { BransjeIkon } from '../../components/icons';
import { getBransjeFlertall } from '../../lib/bransjeInnsikt';
import { hentBransjeBlokk } from '../../lib/bransjeBlokker';
import BransjeBlokk from '../../components/BransjeBlokk';
import AdSenseEnhet from '../../components/AdSenseEnhet';

const BASE_URL = 'https://haandverkerportalen.no';

// Kartlegger til spesifikke schema.org-typer der de finnes, ellers en generisk håndverkertype
const SCHEMA_TYPE = {
  '43.210': 'Electrician',
  '43.221': 'Plumber',
  '43.222': 'HVACBusiness',
  '43.223': 'HVACBusiness',
  '41.000': 'GeneralContractor',
  '43.340': 'HousePainter',
  '43.410': 'RoofingContractor',
};

export default function BedriftSide({ bedrift, relaterte, annonsor, kontekst }) {
  const router = useRouter();

  if (router.isFallback) {
    return (
      <Layout title="Laster...">
        <div style={{ padding: '80px 40px', textAlign: 'center', color: '#6B7280' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}><Hourglass size={32} /></div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Henter bedriftsinformasjon...</div>
        </div>
      </Layout>
    );
  }

  if (!bedrift) return (
    <Layout title="Ikke funnet">
      <div style={{ padding: '80px 40px', textAlign: 'center', color: '#6B7280' }}>
        Bedriften ble ikke funnet.
      </div>
    </Layout>
  );

  const naering = getNaeringByKode(bedrift.naeringskode);
  const nettsideUrl = bedrift.hjemmeside
    ? (bedrift.hjemmeside.startsWith('http') ? bedrift.hjemmeside : `https://${bedrift.hjemmeside}`)
    : null;

  // Toolsinvent er kun relevant for elektrikere og rørleggere, og roterer
  // med Better WorkWear på disse sidene i stedet for å legges ved siden av -
  // delt etter organisasjonsnummer sin paritet, slik at hver bedrift alltid
  // viser samme annonse (stabilt på tvers av sidevisninger og ISR-cacher).
  const TOOLSINVENT_BRANSJER = ['elektriker', 'rorlegger'];
  const visToolsinvent = TOOLSINVENT_BRANSJER.includes(naering?.slug) && Number(bedrift.organisasjonsnummer) % 2 === 0;

  // Fagområdet alene (ikke funksjon/tiltaksklasse) er nok til å fungere som
  // en gjenkjennelig USP-badge ved siden av firmanavnet - fjerner duplikater
  // siden samme fagområde ofte har flere godkjenninger (utførende/prosjekterende).
  const godkjenningFagomrader = bedrift.sentral_godkjenning && Array.isArray(bedrift.sentral_godkjenning_omrader)
    ? [...new Set(bedrift.sentral_godkjenning_omrader.map(o => o.fagomrade).filter(Boolean))].slice(0, 3)
    : [];

  function sporNettsideKlikk() {
    sporHendelse('bedrift_outbound_click', {
      bedrift_navn: bedrift.navn,
      bedrift_orgnr: bedrift.organisasjonsnummer,
      bedrift_bransje: bedrift.naeringskode_tekst,
      bedrift_kommune: bedrift.kommune,
      link_url: bedrift.hjemmeside,
    });
    sporInternHendelse(`/_klikk/bedrift/${bedrift.slug}`);
  }
  const stiftetAar = bedrift.stiftelsesdato?.substring(0, 4);
  // DSB elvirksomhetsregister – kun relevant for elektro (43.210)
  const erElektro = bedrift.naeringskode === '43.210';
  const ikkeDsb = erElektro && bedrift.dsb_registrert === false;
  const dsbOk = erElektro && bedrift.dsb_registrert === true;

  // F-gass-sertifisering (Isovator) – kun relevant for varmepumpemontør
  // (43.222). I motsetning til DSB er dette ikke et lovkrav for hele
  // næringskoden (som også dekker peismontering), så fravær av sertifikat
  // vises nøytralt, ikke som et rødt varsel.
  // Kontaktinfo bedriften selv har oppgitt ved påmelding til fremhevet profil
  const telefonRen = (bedrift.kontakt_telefon || '').replace(/[^\d+]/g, '');
  const visTelefon = bedrift.er_fremhevet && telefonRen.length >= 8;
  const visEpost = bedrift.er_fremhevet && (bedrift.kontakt_epost || '').includes('@');

  const erVarmepumpe = bedrift.naeringskode === '43.222';
  const ikkeFgass = erVarmepumpe && bedrift.fgass_sertifisert === false;
  const fgassOk = bedrift.fgass_sertifisert === true;
  const status = bedrift.konkurs ? 'Konkurs' : bedrift.er_aktiv ? 'Aktiv' : 'Inaktiv';
  const beskrivelse = genererBeskrivelse(bedrift);
  const faq = genererBedriftFaq(bedrift, naering?.visningsnavn);
  const kommuneSlug = bedrift.kommune?.toLowerCase()
    .replace(/\s/g, '-')
    .replace(/æ/g, 'ae')
    .replace(/ø/g, 'o')
    .replace(/å/g, 'a');

  // Bygg adressestreng for kart
  const adresseKart = [bedrift.adresse, bedrift.postnummer, bedrift.poststed]
    .filter(Boolean)
    .join(', ');

  const kartUrl = adresseKart
    ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(adresseKart)}#map=15`
    : null;

  const kartEmbedUrl = adresseKart
    ? `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(adresseKart)}&format=json&limit=1`
    : null;

  // Riktig Brreg-URL
  const brregUrl = `https://w2.brreg.no/enhet/sok/detalj.jsp?orgnr=${bedrift.organisasjonsnummer}`;

  const localBusinessSchema = {
    '@context': 'https://schema.org',
    '@type': ikkeDsb ? 'LocalBusiness' : (SCHEMA_TYPE[bedrift.naeringskode] || 'HomeAndConstructionBusiness'),
    name: bedrift.navn,
    identifier: bedrift.organisasjonsnummer,
    taxID: bedrift.organisasjonsnummer,
    address: {
      '@type': 'PostalAddress',
      ...(bedrift.adresse && { streetAddress: bedrift.adresse }),
      ...(bedrift.postnummer && { postalCode: bedrift.postnummer }),
      ...(bedrift.poststed && { addressLocality: bedrift.poststed }),
      addressCountry: 'NO',
    },
    ...(bedrift.hjemmeside && {
      url: bedrift.hjemmeside.startsWith('http') ? bedrift.hjemmeside : `https://${bedrift.hjemmeside}`,
    }),
    ...(bedrift.stiftelsesdato && { foundingDate: bedrift.stiftelsesdato }),
    ...(bedrift.antall_ansatte != null && { numberOfEmployees: bedrift.antall_ansatte }),
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${BASE_URL}/bedrift/${bedrift.slug}` },
  };

  // Bransjeblokk (testgruppe): FAQ-en vises i blokken og tas med i samme FAQPage-schema
  // Ingen tredjepartsannonser på fremhevede profiler (betalende kunder) eller på sider vi har satt noindex
  const visAdsense = !bedrift.er_fremhevet && !ikkeDsb && !ikkeFgass && !annonsor;
  const bransjeBlokk = naering ? hentBransjeBlokk(naering.slug, bedrift.organisasjonsnummer) : null;
  const faqForSchema = [...faq, ...(bransjeBlokk ? bransjeBlokk.faq : [])];

  const faqSchema = faqForSchema.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqForSchema.map(item => ({
      '@type': 'Question',
      name: item.sp,
      acceptedAnswer: { '@type': 'Answer', text: item.sv },
    })),
  } : null;

  // Brødsmulesti for søkemotorer - samme ledd som den synlige brødsmulestien
  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: 'Forside', item: BASE_URL },
      ...(naering ? [{ name: naering.visningsnavn, item: `${BASE_URL}/${naering.slug}` }] : []),
      ...(naering && bedrift.kommune ? [{ name: bedrift.kommune, item: `${BASE_URL}/${naering.slug}/${kommuneSlug}` }] : []),
      { name: bedrift.navn, item: `${BASE_URL}/bedrift/${bedrift.slug}` },
    ].map((ledd, i) => ({ '@type': 'ListItem', position: i + 1, ...ledd })),
  };

  // Meta description: adresse, bransje og de faktaene vi har (stiftelsesår, ansatte)
  const bransjeNavn = naering?.visningsnavn?.toLowerCase() || 'håndverker';
  const stedDel = [bedrift.adresse, [bedrift.postnummer, bedrift.poststed].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const faktaDel = [
    stiftetAar ? `Stiftet ${stiftetAar}` : null,
    bedrift.antall_ansatte > 0 ? `${bedrift.antall_ansatte} ansatte` : null,
  ].filter(Boolean).join(', ');
  const stedNavn = bedrift.kommune || bedrift.poststed;
  const metaBeskrivelse = `${bedrift.navn} – ${bransjeNavn} i ${stedNavn}.${stedDel ? ` Adresse: ${stedDel}.` : ''}${faktaDel ? ` ${faktaDel}.` : ''} Org.nr ${bedrift.organisasjonsnummer}. Se kontaktinfo og andre ${naering ? getBransjeFlertall(naering.slug, naering.visningsnavn) : 'håndverkere'} i ${stedNavn}.`;

  return (
    <Layout
      title={ikkeDsb
        ? `${bedrift.navn} i ${bedrift.kommune}`
        : `${bedrift.navn} – ${naering?.visningsnavn || 'Håndverker'} i ${bedrift.kommune}`}
      description={ikkeDsb
        ? `${bedrift.navn} i ${bedrift.poststed} er ikke registrert i DSBs elvirksomhetsregister. Org.nr: ${bedrift.organisasjonsnummer}.`
        : metaBeskrivelse}
      canonical={`/bedrift/${bedrift.slug}`}
    >
      <Head>
        {(ikkeDsb || ikkeFgass) && <meta name="robots" content="noindex, follow" />}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(localBusinessSchema) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }}
        />
        {faqSchema && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }}
          />
        )}
      </Head>

      <section className={styles.hero}>
        <div className="container">
          <nav className="breadcrumb">
            <a href="/">Forside</a>
            <span className="breadcrumb__sep">/</span>
            {naering && <a href={`/${naering.slug}`}>{naering.visningsnavn}</a>}
            {naering && bedrift.kommune && (
              <>
                <span className="breadcrumb__sep">/</span>
                <a href={`/${naering.slug}/${kommuneSlug}`}>{bedrift.kommune}</a>
              </>
            )}
            <span className="breadcrumb__sep">/</span>
            <span>{bedrift.navn}</span>
          </nav>

          <div className={styles.heroInner}>
            <div className={styles.heroIcon}>
              {bedrift.logo_url ? (
                <img src={bedrift.logo_url} alt={`${bedrift.navn} logo`} />
              ) : (
                <BransjeIkon slug={naering?.slug} size={34} />
              )}
            </div>
            <div>
              <div className={styles.tagger}>
                {bedrift.er_fremhevet && (
                  <span className={styles.badgeFremhevet}>
                    <Star size={10} fill="currentColor" strokeWidth={0} /> Fremhevet profil
                  </span>
                )}
                <span className={`tag ${bedrift.er_aktiv && !bedrift.konkurs ? 'tag--green' : 'tag--red'}`}>{status}</span>
                {naering && !ikkeDsb && (
                  <span className="tag tag--blue">{ikkeFgass ? bedrift.naeringskode_tekst : naering.visningsnavn}</span>
                )}
                {dsbOk && <span className="tag tag--green">Registrert hos DSB</span>}
                {ikkeDsb && <span className="tag tag--red">Ikke i DSBs elvirksomhetsregister</span>}
                {fgassOk && (
                  <a
                    href="https://www.isovator.no/sertifisering/f-gass-sertifisering-kulde-og-varmepumper/f-gass-sertifiserte-bedrifter/alle"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="tag tag--green"
                  >
                    F-gass-sertifisert{bedrift.fgass_kategori ? ` (kat. ${bedrift.fgass_kategori})` : ''}
                  </a>
                )}
                {bedrift.mva_registrert && <span className="tag tag--muted">MVA-reg.</span>}
              </div>
              <div className={styles.navnRad}>
                <h1 className={styles.navn}>{bedrift.navn}</h1>
                {godkjenningFagomrader.length > 0 && (
                  <div className={styles.godkjenningBadgeRad}>
                    {godkjenningFagomrader.map(fag => (
                      <span key={fag} className={styles.godkjenningBadge}>
                        <Check size={11} strokeWidth={3} /> {fag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <p className={styles.adresse}>
                {bedrift.adresse ? `${bedrift.adresse}, ` : ''}{bedrift.postnummer} {bedrift.poststed}
              </p>
            </div>
            {bedrift.er_fremhevet && (
              <div className={styles.heroStats}>
                {stiftetAar && (
                  <div className={styles.heroStat}>
                    <span className={styles.heroStatNum}>{stiftetAar}</span>
                    <span className={styles.heroStatLabel}>Etablert</span>
                  </div>
                )}
                {bedrift.antall_ansatte != null && (
                  <div className={styles.heroStat}>
                    <span className={styles.heroStatNum}>{bedrift.antall_ansatte}</span>
                    <span className={styles.heroStatLabel}>Ansatte</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {ikkeDsb && (
        <div className="container">
          <div className={styles.dsbVarsel} role="note">
            <strong>Ikke funnet i DSBs elvirksomhetsregister.</strong>{' '}
            Bedriften er registrert i Brønnøysundregistrene med næringskode for elektrisk
            installasjonsarbeid, men vi finner den ikke i elvirksomhetsregisteret. Bare registrerte
            virksomheter har lov til å utføre elektrisk arbeid.{' '}
            <a href="https://elvirksomhetsregisteret.dsb.no/" target="_blank" rel="noopener noreferrer">
              Sjekk selv hos DSB
            </a>{' '}
            før du bestiller.
          </div>
        </div>
      )}

      {ikkeFgass && (
        <div className="container">
          <div className={styles.fgassVarsel} role="note">
            Vi finner ikke bedriften i Isovators liste over F-gass-sertifiserte virksomheter.
            Montering og service av varmepumper krever F-gass-sertifisering.
          </div>
        </div>
      )}

      <div className="container">
        <div className={styles.layout}>
          <main className={styles.main}>

            {(bedrift.egen_beskrivelse || beskrivelse) && (
              <div className={`${styles.boks} ${styles.seksjonBeskrivelse}`}>
                <p className={styles.beskrivelse}>{bedrift.egen_beskrivelse || beskrivelse}</p>
                {kontekst && kontekst.setninger.length > 0 && (
                  <p className={styles.kontekst}>
                    {kontekst.setninger.join(' ')}
                    {kontekst.naboer.length > 0 && (
                      <>
                        {' '}Se også{' '}
                        {kontekst.naboer.map((n, i) => (
                          <span key={n.slug}>
                            {i > 0 && (i === kontekst.naboer.length - 1 ? ' og ' : ', ')}
                            <a href={`/bedrift/${n.slug}`}>{n.navn}</a>
                          </span>
                        ))}.
                      </>
                    )}
                  </p>
                )}
                {bedrift.er_fremhevet && bedrift.spesialiteter && (
                  <div className={styles.tagRad}>
                    {bedrift.spesialiteter.split(',').map(s => s.trim()).filter(Boolean).map(s => (
                      <span key={s} className={styles.spesialitetTag}>{s}</span>
                    ))}
                  </div>
                )}
                {nettsideUrl ? (
                  <a
                    href={nettsideUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.beskrivelseLenke}
                    onClick={sporNettsideKlikk}
                  >
                    <Globe size={14} /> Gå til nettside
                  </a>
                ) : (
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(bedrift.navn)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.beskrivelseLenke}
                  >
                    Finn nettside via Google →
                  </a>
                )}
              </div>
            )}
            <div className={`${styles.boks} ${styles.seksjonFakta}`}>
              <h2 className={styles.boksTitle}>Om bedriften</h2>
              <dl className={styles.detaljer}>
                {[
                  ['Firmanavn', bedrift.navn],
                  ['Daglig leder', bedrift.daglig_leder_navn],
                  ['Org.nummer', bedrift.organisasjonsnummer],
                  ['Organisasjonsform', bedrift.organisasjonsform],
                  ['Bransje', `${bedrift.naeringskode_tekst} (${bedrift.naeringskode})`],
                  ['Ansatte', bedrift.antall_ansatte != null ? bedrift.antall_ansatte : 'Ikke oppgitt'],
                  ['Stiftet', stiftetAar || '—'],
                  ['Status', status],
                ].map(([label, verdi]) => verdi ? (
                  <div key={label} className={styles.rad}>
                    <dt>{label}</dt>
                    <dd>{verdi}</dd>
                  </div>
                ) : null)}
              </dl>
            </div>

            {bedrift.sentral_godkjenning && (
              <details className={`${styles.boks} ${styles.seksjonKvalifikasjoner} ${styles.kvalBoks}`}>
                <summary className={styles.kvalSummary}>
                  <span className={styles.kvalSummaryTekst}>
                    <Check size={13} strokeWidth={3} />
                    Sentral godkjenning (DiBK)
                    {bedrift.sentral_godkjenning_utlop && ` — gyldig til ${new Date(bedrift.sentral_godkjenning_utlop).toLocaleDateString('no')}`}
                  </span>
                  <span className={styles.kvalPil}>
                    <span className={styles.kvalPilLukket}>Les mer</span>
                    <span className={styles.kvalPilApen}>Vis mindre</span>
                  </span>
                </summary>
                <div className={styles.kvalInnhold}>
                  {Array.isArray(bedrift.sentral_godkjenning_omrader) && bedrift.sentral_godkjenning_omrader.length > 0 && (
                    <ul className={styles.forBedrifterListe}>
                      {bedrift.sentral_godkjenning_omrader.map((o, i) => (
                        <li key={i}>
                          <Check size={13} strokeWidth={3} /> {o.fagomrade} ({o.funksjon}, TK{o.tiltaksklasse})
                        </li>
                      ))}
                    </ul>
                  )}
                  <a
                    href={`https://sgregister.dibk.no/enterprises/${bedrift.organisasjonsnummer}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.googleLenke}
                  >
                    Se godkjenningen hos DiBK →
                  </a>
                </div>
              </details>
            )}

            <div className={`${styles.boks} ${styles.seksjonAdresse}`}>
              <h2 className={styles.boksTitle}>Adresse og kart</h2>
              <p className={styles.adresseTekst}>
                {bedrift.adresse && <span>{bedrift.adresse}<br /></span>}
                {bedrift.postnummer} {bedrift.poststed}<br />
                {bedrift.kommune} kommune
              </p>
              <Kart adresse={bedrift.adresse} postnummer={bedrift.postnummer} poststed={bedrift.poststed} />
            </div>

            <div className={styles.seksjonAnnonseBred}>
              {annonsor
                ? <Annonse annonsor={annonsor} variant="bred" bransjeSlug={naering?.slug} />
                : <AnnonseGuleholmen bransjeSlug={naering?.slug} variant="bred" />}
            </div>

            {faq.length > 0 && (
              <div className={`${styles.boks} ${styles.seksjonFaq}`}>
                <h2 className={styles.faqTitle}>Ofte stilte spørsmål</h2>
                <div className={styles.faqListe}>
                  {faq.map((item, i) => (
                    <details key={i} className={styles.faqItem}>
                      <summary className={styles.faqSpm}>{item.sp}</summary>
                      <p className={styles.faqSvar}>{item.sv}</p>
                    </details>
                  ))}
                </div>
              </div>
            )}

            {bransjeBlokk && (
              <div className={styles.seksjonBransje}>
                <BransjeBlokk blokk={bransjeBlokk} bransjeNavn={naering.visningsnavn} />
              </div>
            )}

            {visAdsense && (
              <div className={styles.seksjonAdsense1}><AdSenseEnhet type="display" /></div>
            )}

            {!bedrift.er_fremhevet && relaterte.length > 0 && (
              <div className={styles.relaterteSection}>
                <h3 className={styles.relTitle}>
                  Andre {naering ? getBransjeFlertall(naering.slug, naering.visningsnavn) : ''} i {bedrift.kommune}
                </h3>
                <div className={styles.relGrid}>
                  {relaterte.slice(0, 3).map(b => <BedriftKort key={b.organisasjonsnummer} bedrift={b} />)}
                </div>
                {relaterte.length > 3 && (
                  <ul className={styles.relListe}>
                    {relaterte.slice(3).map(b => (
                      <li key={b.organisasjonsnummer}>
                        <a href={`/bedrift/${b.slug}`} className={styles.relLenke}>{b.navn}</a>
                      </li>
                    ))}
                  </ul>
                )}
                {naering && (
                  <a href={`/${naering.slug}/${kommuneSlug}`} className={styles.seAlle}>
                    Se alle i {bedrift.kommune} →
                  </a>
                )}
              </div>
            )}
            {visAdsense && relaterte.length > 0 && (
              <div className={styles.seksjonAdsense2}><AdSenseEnhet type="display" /></div>
            )}
          </main>

          <aside className={styles.aside}>
            <div className={styles.kontaktBoks}>
              <h2 className={styles.boksTitle}>Kontakt</h2>
              {visTelefon && (
                <a href={`tel:${telefonRen}`} className={`btn btn--primary ${styles.kontaktBtn}`}>
                  <Phone size={16} /> Ring {bedrift.kontakt_telefon}
                </a>
              )}
              {visEpost && (
                <a href={`mailto:${bedrift.kontakt_epost}`} className={`btn btn--outline ${styles.brregBtn}`}>
                  <Mail size={15} /> {bedrift.kontakt_epost}
                </a>
              )}
              {nettsideUrl ? (
                <a
                  href={nettsideUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`btn btn--primary ${styles.kontaktBtn}`}
                  onClick={sporNettsideKlikk}
                >
                  <Globe size={16} /> Gå til nettside
                </a>
              ) : (
                <a
                  href={`https://www.google.com/search?q=${encodeURIComponent(bedrift.navn)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.googleLenke}
                >
                  Finn nettside via Google →
                </a>
              )}
              <a
                href={brregUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`btn btn--outline ${styles.brregBtn}`}
              >
                Se på Brreg.no →
              </a>
              {!bedrift.er_fremhevet && (
                <div className={styles.forBedrifterBoks}>
                  <strong>Er dette bedriften din?</strong>
                  <p>Bli fremhevet øverst i søkeresultatene og vis frem det dere er best på.</p>
                  <ul className={styles.forBedrifterListe}>
                    <li><Check size={13} strokeWidth={3} /> Øverst i søkeresultatene</li>
                    <li><Check size={13} strokeWidth={3} /> Logo og beskrivelse</li>
                    <li><Check size={13} strokeWidth={3} /> Spesialiteter for mer treffsikre søk</li>
                  </ul>
                  <a href="/for-bedrifter" className={`btn btn--primary ${styles.forBedrifterBtn}`}>
                    Se hva vi tilbyr →
                  </a>
                </div>
              )}
            </div>
            <div className={styles.seksjonAnnonse}>
              {visToolsinvent
                ? <AnnonseToolsinvent bransjeSlug={naering?.slug} />
                : <AnnonseBww bransjeSlug={naering?.slug} />}
              {annonsor && (
                <Annonse annonsor={annonsor} variant="kompakt" bransjeSlug={naering?.slug} />
              )}
            </div>
          </aside>
        </div>
      </div>
    </Layout>
  );
}

export async function getStaticPaths() {
  return { paths: [], fallback: 'blocking' };
}

export async function getStaticProps({ params }) {
  const bedrift = await getBedriftBySlug(params.slug);
  // Deaktiverte bedrifter (f.eks. byttet næringskode og er ikke lenger håndverk)
  // skal ikke vises. Konkursbo beholder profilen sin - de får søketrafikk.
  if (!bedrift || (!bedrift.er_aktiv && bedrift.konkurs !== true)) return { notFound: true };
  const relaterte = await getRelaterteBedrifter(bedrift.naeringskode, bedrift.kommunenummer, bedrift.slug);
  const naering = getNaeringByKode(bedrift.naeringskode);
  const annonsor = await getAnnonsorForBransje(naering?.slug);

  // Kontekst mot andre i samme bransje og kommune (bare ferdig utledede setninger sendes til siden)
  const peers = naering && bedrift.kommunenummer
    ? await getBedrifterForKontekst(bedrift.naeringskode, bedrift.kommunenummer)
    : [];
  const kontekst = naering
    ? lagKontekst(bedrift, peers, getBransjeFlertall(naering.slug, naering.visningsnavn))
    : null;

  return {
    props: { bedrift, relaterte, annonsor, kontekst },
    revalidate: 86400,
  };
}
