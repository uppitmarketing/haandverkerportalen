// pages/[naering]/[kommune].jsx
import { Fragment } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import Layout from '../../components/Layout';
import BedriftKort from '../../components/BedriftKort';
import Annonse from '../../components/Annonse';
import AdSenseEnhet from '../../components/AdSenseEnhet';
import { NAERINGSKODER, KOMMUNER, getBedrifterByKategoriOgKommune, getNaeringBySlug, getKommunerRangertForNaering } from '../../lib/db';
import { getAnnonsorForBransje } from '../../lib/annonsorer';
import { safeJsonLd } from '../../lib/jsonLd';
import { getBransjeInnsikt, getBransjeFlertall } from '../../lib/bransjeInnsikt';
import { getBransjeSynonymer, bransjeTittelNavn } from '../../lib/bransjeSynonymer';
import { finnTettsteder, nummerertListe } from '../../lib/tettsteder';
import { getFylkeByNavn } from '../../lib/fylker';
import { lagKommuneTall } from '../../lib/kommuneKontekst';
import { getArtiklerForBransje, getGenerelleArtikler } from '../../lib/artikler';
import { BransjeIkon } from '../../components/icons';
import { Hourglass } from 'lucide-react';
import styles from '../../styles/Kategori.module.css';

const BASE_URL = 'https://haandverkerportalen.no';

export default function KategoriSide({ bedrifter, naering, kommune, fylke, total, annonsor, naboKommuner = [], rang = null }) {
  const router = useRouter();

  if (router.isFallback) {
    return (
      <Layout title="Laster...">
        <div style={{ padding: '80px 40px', textAlign: 'center', color: '#6B7280' }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}><Hourglass size={32} /></div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Henter bedrifter...</div>
        </div>
      </Layout>
    );
  }

  if (!naering) return (
    <Layout title="Ikke funnet">
      <div style={{ padding: '80px 40px', textAlign: 'center' }}>Siden ble ikke funnet.</div>
    </Layout>
  );

  const tittelNavn = bransjeTittelNavn(naering.slug, naering.visningsnavn);
  const fylkeSide = fylke ? getFylkeByNavn(fylke) : null;
  const tittelNavnLiten = tittelNavn.replace(naering.visningsnavn, naering.visningsnavn.toLowerCase());
  const tittel = `${tittelNavn} i ${kommune}`;
  const synonymForklaring = getBransjeSynonymer(naering.slug).forklaring;
  const tettsteder = finnTettsteder(bedrifter, kommune);
  // Egne annonser bare på sider med nok innhold (AdSense-reglene), og ikke på tomme sider
  // Heller ikke når en betalende annonsør har plassen (lovet eksklusiv synlighet)
  const visAnnonser = total >= 5 && !annonsor;
  const annonseMidtILista = visAnnonser && bedrifter.length > 12;
  const tall = lagKommuneTall({ bedrifter, total, kommune, fylke, flertall: getBransjeFlertall(naering.slug, naering.visningsnavn), rang });
  const kommuneSlugUrl = kommune.toLowerCase().replace(/\s/g, '-');
  const innsikt = getBransjeInnsikt(naering.slug);
  const flertall = getBransjeFlertall(naering.slug, naering.visningsnavn);
  const relevanteArtikler = [...getArtiklerForBransje(naering.slug), ...getGenerelleArtikler()];

  const stiftelsesAar = bedrifter
    .map(b => b.stiftelsesdato ? parseInt(b.stiftelsesdato.substring(0, 4), 10) : null)
    .filter(aar => aar && !Number.isNaN(aar));
  const eldsteAar = stiftelsesAar.length ? Math.min(...stiftelsesAar) : null;

  const nyesteAar = stiftelsesAar.length ? Math.max(...stiftelsesAar) : null;

  const ansatteTall = bedrifter
    .map(b => b.antall_ansatte)
    .filter(n => typeof n === 'number' && n > 0);
  const storsteAntallAnsatte = ansatteTall.length ? Math.max(...ansatteTall) : null;
  const gjennomsnittAnsatte = ansatteTall.length
    ? Math.round((ansatteTall.reduce((sum, n) => sum + n, 0) / ansatteTall.length) * 10) / 10
    : null;

  const antallMedNettside = bedrifter.filter(b => b.har_hjemmeside).length;
  const andelMedNettside = bedrifter.length > 0 ? Math.round((antallMedNettside / bedrifter.length) * 100) : 0;

  let stedTekst = fylke ? `${kommune} ligger i ${fylke} fylke.` : '';
  if (eldsteAar) stedTekst += ` Den eldste bedriften i oversikten ble etablert i ${eldsteAar}${nyesteAar && nyesteAar !== eldsteAar ? `, og den nyeste i ${nyesteAar}` : ''}.`;
  if (storsteAntallAnsatte) stedTekst += ` Den største har ${storsteAntallAnsatte} ansatte${gjennomsnittAnsatte ? ` (snittet er ${gjennomsnittAnsatte})` : ''}.`;

  const faq = [
    {
      sp: `Hvor mange ${flertall} er det i ${kommune}?`,
      sv: `${total} ${flertall} er registrert i ${kommune} ifølge Brønnøysundregistrene.`,
    },
    {
      sp: `Er bedriftene på HåndverkerPortalen godkjente?`,
      sv: `Alle bedriftene er registrerte norske foretak i Brønnøysundregistrene. Det er ikke det samme som en godkjenning. For elektrikere viser vi bare virksomheter som er registrert i DSBs elvirksomhetsregister. For andre fag bør du selv sjekke referanser, og gjerne om bedriften har sentral godkjenning. Hent alltid inn flere tilbud.`,
    },
  ];

  // Ekte, spesifikke fakta fremfor omskrevet mal-tekst - navngir faktisk
  // bedrift og lenker til profilen, i stedet for bare å gjenta tallene som
  // allerede står i stedTekst over.
  const storsteBedrift = bedrifter.reduce((best, b) => (
    typeof b.antall_ansatte === 'number' && b.antall_ansatte > 0 && (!best || b.antall_ansatte > best.antall_ansatte) ? b : best
  ), null);
  if (storsteBedrift) {
    faq.push({
      sp: `Hvilken ${naering.visningsnavn.toLowerCase()} i ${kommune} har flest ansatte?`,
      sv: `${storsteBedrift.navn} har flest ansatte blant ${flertall} i ${kommune}, med ${storsteBedrift.antall_ansatte} registrerte ansatte ifølge Brønnøysundregistrene.`,
    });
  }

  const eldsteBedrift = bedrifter.reduce((best, b) => {
    const aar = b.stiftelsesdato ? parseInt(b.stiftelsesdato.substring(0, 4), 10) : null;
    if (!aar || Number.isNaN(aar)) return best;
    return !best || aar < best.aar ? { bedrift: b, aar } : best;
  }, null);
  if (eldsteBedrift) {
    faq.push({
      sp: `Hvilken ${naering.visningsnavn.toLowerCase()} i ${kommune} har lengst historie?`,
      sv: `${eldsteBedrift.bedrift.navn} er den eldste registrerte ${naering.visningsnavn.toLowerCase()}en i ${kommune}, etablert i ${eldsteBedrift.aar}.`,
    });
  }

  // Gjenbruker allerede faktasjekket innhold fra guide-artiklene i stedet for
  // å finne opp nye råd - bransjespesifikk artikkel prioriteres over generell
  // (relevanteArtikler er allerede sortert sånn).
  const guideMedFaq = relevanteArtikler.find(a => Array.isArray(a.faq) && a.faq.length > 0);
  if (guideMedFaq) {
    faq.push(...guideMedFaq.faq.slice(0, 2));
  }

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(item => ({
      '@type': 'Question',
      name: item.sp,
      acceptedAnswer: { '@type': 'Answer', text: item.sv },
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Forside', item: BASE_URL },
      { '@type': 'ListItem', position: 2, name: naering.visningsnavn, item: `${BASE_URL}/${naering.slug}` },
      ...(fylkeSide ? [{ '@type': 'ListItem', position: 3, name: fylkeSide.navn, item: `${BASE_URL}/${naering.slug}/fylke/${fylkeSide.slug}` }] : []),
      { '@type': 'ListItem', position: fylkeSide ? 4 : 3, name: kommune, item: `${BASE_URL}/${naering.slug}/${kommuneSlugUrl}` },
    ],
  };

  // Styrker relevanssignalet for nettopp "{bransje} {sted}"-søk ved å gjøre
  // eksplisitt for søkemotoren at siden er en liste over bedrifter av denne
  // typen på dette stedet - avgrenset til de første 50 for å unngå enorme
  // JSON-LD-payloads på de største kommunene.
  const itemListSchema = bedrifter.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: bedrifter.slice(0, 50).map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: `${BASE_URL}/bedrift/${b.slug}`,
      name: b.navn,
    })),
  } : null;

  return (
    <Layout
      title={total > 0 ? `${tittel} – ${total} ${total === 1 ? 'bedrift' : 'bedrifter'}` : tittel}
      description={`Sammenlign ${total} registrerte ${flertall} i ${kommune}${storsteAntallAnsatte ? `, med opptil ${storsteAntallAnsatte} ansatte i de største` : ''}. Verifisert mot Brønnøysundregistrene — se kontaktinfo og ta kontakt gratis.`}
      canonical={`/${naering.slug}/${kommuneSlugUrl}`}
    >
      <Head>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(faqSchema) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(breadcrumbSchema) }} />
        {itemListSchema && (
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJsonLd(itemListSchema) }} />
        )}
        {total === 0 && <meta name="robots" content="noindex,follow" />}
      </Head>

      <section className={styles.hero}>
        <div className="container">
          <nav className="breadcrumb">
            <a href="/">Forside</a>
            <span className="breadcrumb__sep">/</span>
            <a href={`/${naering.slug}`}>{naering.visningsnavn}</a>
            <span className="breadcrumb__sep">/</span>
            {fylkeSide && (
              <>
                <a href={`/${naering.slug}/fylke/${fylkeSide.slug}`}>{fylkeSide.navn}</a>
                <span className="breadcrumb__sep">/</span>
              </>
            )}
            <span>{kommune}</span>
          </nav>
          <div className={styles.heroInner}>
            <div>
              <div className={styles.heroIcon}><BransjeIkon slug={naering.slug} size={28} /></div>
              <h1 className={styles.heroTitle}>{tittel}</h1>
              <p className={styles.heroDesc}>
                <strong>{total} registrerte bedrifter</strong> innen {tittelNavnLiten} i {kommune}.
                {tettsteder.length > 0 && <> Dekker blant annet {nummerertListe(tettsteder)}.</>}{' '}
                Data fra Brønnøysundregistrene.
              </p>
            </div>
            <div className={styles.heroStats}>
              <div className={styles.heroStat}>
                <span className={styles.heroStatNum}>{total}</span>
                <span className={styles.heroStatLabel}>Bedrifter</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container">
        {annonsor
          ? <Annonse annonsor={annonsor} variant="bred" bransjeSlug={naering.slug} />
          : visAnnonser
            ? <div className={styles.annonseSlot}><AdSenseEnhet type="display" /></div>
            : <Annonse annonsor={null} variant="bred" bransjeSlug={naering.slug} />}
      </div>

      <section className={styles.bedrifterSection}>
        <div className="container">
          <div className={styles.secHeader}>
            <h2 className={styles.secTitle}>Alle {flertall} i {kommune}</h2>
            <span className={styles.antall}>{total} bedrifter</span>
          </div>
          {bedrifter.length > 0 ? (
            <div className={styles.grid}>
              {bedrifter.map((b, i) => (
                <Fragment key={b.organisasjonsnummer}>
                  <BedriftKort bedrift={b} />
                  {annonseMidtILista && i === 8 && (
                    <div className={styles.annonseRad}><AdSenseEnhet type="display" /></div>
                  )}
                </Fragment>
              ))}
            </div>
          ) : (
            <div className={styles.tomt}>Ingen bedrifter funnet for denne kombinasjonen.</div>
          )}
        </div>
      </section>

      {visAnnonser && !annonseMidtILista && (
        <div className="container"><AdSenseEnhet type="display" /></div>
      )}

      <section className={styles.seoTekst}>
        <div className="container--narrow">
          <p>
            HåndverkerPortalen har <strong>{total} registrerte {flertall} i {kommune}</strong>, ifølge Brønnøysundregistrene.
          </p>
          {stedTekst && <p>{stedTekst}</p>}
          {synonymForklaring && <p>{synonymForklaring}</p>}

          {(tall.avsnitt.length > 0 || tall.storste.length > 0) && (
            <>
              <h2>{naering.visningsnavn} i {kommune} i tall</h2>
              {tall.avsnitt.map((tekst, i) => <p key={i}>{tekst}</p>)}
              {tall.storste.length > 0 && (
                <p>
                  De største etter antall ansatte er{' '}
                  {tall.storste.map((b, i) => (
                    <span key={b.slug}>
                      {i > 0 && (i === tall.storste.length - 1 ? ' og ' : ', ')}
                      <a href={`/bedrift/${b.slug}`}>{b.navn}</a> ({b.ansatte})
                    </span>
                  ))}.
                </p>
              )}
              {bedrifter.length > 0 && (
                <p>{antallMedNettside} av {bedrifter.length} ({andelMedNettside} %) har egen nettside.</p>
              )}
            </>
          )}

          <details className={styles.generell}>
            <summary>Pris og sjekkliste for {naering.visningsnavn.toLowerCase()} (generelt)</summary>
            <h2>Hva koster en {naering.visningsnavn.toLowerCase()}?</h2>
            <p>{innsikt.prisTekst}</p>
            <h2>Slik finner du riktig {naering.visningsnavn.toLowerCase()}</h2>
            <ul>
              {innsikt.punkter.map((punkt, i) => <li key={i}>{punkt}</li>)}
            </ul>
            {relevanteArtikler[0] && (
              <p><a href={`/artikler/${relevanteArtikler[0].slug}`}>Les guiden: {relevanteArtikler[0].tittel} →</a></p>
            )}
          </details>
        </div>
      </section>

      <section className={styles.faq}>
        <div className="container--narrow">
          <h2 className={styles.faqTitle}>Vanlige spørsmål</h2>
          <div className={styles.faqListe}>
            {faq.map((item, i) => (
              <details key={i} className={styles.faqItem}>
                <summary className={styles.faqSpm}>{item.sp}</summary>
                <p className={styles.faqSvar}>{item.sv}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {visAnnonser && (
        <div className="container"><AdSenseEnhet type="display" /></div>
      )}

      {relevanteArtikler.length > 0 && (
        <section className={styles.relaterte}>
          <div className="container">
            <h2 className={styles.secTitle}>Nyttige guider</h2>
            <div className={styles.relaterteGrid}>
              {relevanteArtikler.map(a => (
                <a key={a.slug} href={`/artikler/${a.slug}`} className={styles.relKort}>
                  <span>{a.tittel}</span>
                  <span>→</span>
                </a>
              ))}
            </div>
          </div>
        </section>
      )}

      <section className={styles.relaterte}>
        <div className="container">
          <h2 className={styles.secTitle}>Andre bransjer i {kommune}</h2>
          <div className={styles.relaterteGrid}>
            {NAERINGSKODER.filter(n => n.slug !== naering.slug).slice(0, 4).map(n => (
              <a key={n.slug} href={`/${n.slug}/${kommuneSlugUrl}`} className={styles.relKort}>
                <BransjeIkon slug={n.slug} size={15} />
                <span>{n.visningsnavn} i {kommune}</span>
                <span>→</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      {naboKommuner.length > 0 && (
        <section className={styles.relaterte}>
          <div className="container">
            <h2 className={styles.secTitle}>{naering.visningsnavn} i andre kommuner i {fylke}</h2>
            {fylkeSide && (
              <a href={`/${naering.slug}/fylke/${fylkeSide.slug}`} className={styles.relKort} style={{ marginTop: 12 }}>
                <span>Se alle {flertall} i {fylkeSide.navn}</span>
                <span>→</span>
              </a>
            )}
            <div className={styles.relaterteGrid}>
              {naboKommuner.map(k => (
                <a key={k.slug} href={`/${naering.slug}/${k.slug}`} className={styles.relKort}>
                  <BransjeIkon slug={naering.slug} size={15} />
                  <span>{naering.visningsnavn} i {k.navn} ({k.antallBedrifter})</span>
                  <span>→</span>
                </a>
              ))}
            </div>
          </div>
        </section>
      )}
    </Layout>
  );
}

export async function getStaticPaths() {
  return { paths: [], fallback: 'blocking' };
}

export async function getStaticProps({ params }) {
  const { naering: naeringSlug, kommune: kommuneSlug } = params;
  const { bedrifter, naering, kommuneNavn, fylke, total } = await getBedrifterByKategoriOgKommune(naeringSlug, kommuneSlug);

  if (!naering || !kommuneNavn) return { notFound: true };

  const annonsor = await getAnnonsorForBransje(naering.slug);

  // Nabokommuner: kommuner i samme fylke som faktisk har bedrifter i bransjen
  // (de største først) - tomme kommunesider er noindex og skal ikke lenkes til.
  const rangert = fylke ? await getKommunerRangertForNaering(naering.slug, 1000) : [];
  const naboKommuner = rangert
    .filter(k => k.fylke === fylke && k.navn !== kommuneNavn)
    .slice(0, 6)
    .map(k => ({ navn: k.navn, slug: k.slug, antallBedrifter: k.antallBedrifter }));

  // Plassering i fylket og landet etter antall bedrifter i bransjen
  const alleKommuner = await getKommunerRangertForNaering(naering.slug, 1000);
  const denne = alleKommuner.find(k => k.navn === kommuneNavn);
  const iFylket = fylke ? alleKommuner.filter(k => k.fylke === fylke) : [];
  const rang = denne
    ? {
        nasjonal: 1 + alleKommuner.filter(k => k.antallBedrifter > denne.antallBedrifter).length,
        antallNasjonalt: alleKommuner.length,
        fylke: iFylket.length ? 1 + iFylket.filter(k => k.antallBedrifter > denne.antallBedrifter).length : null,
        antallFylke: iFylket.length,
      }
    : null;

  return {
    props: { bedrifter, naering, kommune: kommuneNavn, fylke, total, annonsor, naboKommuner, rang },
    revalidate: 86400,
  };
}
