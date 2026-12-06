// pages/personvern.jsx
import Layout from '../components/Layout';
import styles from '../styles/Info.module.css';

export default function Personvern() {
  return (
    <Layout title="Personvern – HåndverkerPortalen">
      <div className={styles.page}>
        <div className="container--narrow">
          <h1 className={styles.title}>Personvern</h1>
          <p className={styles.lead}>HåndverkerPortalen respekterer ditt personvern.</p>
          <h2 className={styles.heading}>Hvilke data samler vi inn?</h2>
          <p className={styles.tekst}>Vi lagrer ikke personopplysninger om besøkende i våre egne systemer. Google kan sette informasjonskapsler for måling og annonser, som beskrevet under «Informasjonskapsler». Bedriftsinformasjon er hentet fra offentlige registre og er underlagt NLOD-lisensen.</p>
          <h2 className={styles.heading}>Hvilke bedrifter vises på portalen?</h2>
          <p className={styles.tekst}>HåndverkerPortalen viser kun aksjeselskaper (AS) registrert i Brønnøysundregistrene. Enkeltpersonforetak (ENK) er fjernet fra registeret, da disse er direkte knyttet til en fysisk person og dermed regnes som personopplysninger.</p>
          <h2 className={styles.heading}>Sletting av data</h2>
          <p className={styles.tekst}>Ønsker du at din bedrift skal fjernes fra HåndverkerPortalen, kan du be om dette ved å sende en e-post til <a className={styles.lenke} href="mailto:petter@uppit.no">petter@uppit.no</a>. Vi behandler henvendelser om sletting fortløpende.</p>
          <h2 className={styles.heading}>Informasjonskapsler</h2>
          <p className={styles.tekst}>Siden bruker informasjonskapsler og lignende teknologi fra Google til to formål: å måle hvordan siden brukes (via Google Tag Manager) og å vise annonser (Google AdSense). Besøkende i EØS, Storbritannia og Sveits får ved første besøk spørsmål om samtykke, og kan avslå. Du kan når som helst slette informasjonskapsler i nettleseren din og endre annonseinnstillingene dine på <a className={styles.lenke} href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">adssettings.google.com</a>.</p>
          <p className={styles.tekst}>I tillegg teller vi sidevisninger i vår egen database for å se hvilke sider som brukes. Dette lagrer ikke personopplysninger og bruker ikke informasjonskapsler.</p>
          <h2 className={styles.heading}>Kontakt</h2>
          <p className={styles.tekst}>Spørsmål? Kontakt oss på <a className={styles.lenke} href="mailto:petter@uppit.no">petter@uppit.no</a></p>
        </div>
      </div>
    </Layout>
  );
}
