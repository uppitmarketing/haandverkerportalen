// components/Nokkeltall.jsx
// Nøkkeltall fra siste innleverte årsregnskap (Regnskapsregisteret). Tallene vises nøytralt.
import { formaterBelop, omsetningSetning } from '../lib/regnskapTekst';
import styles from './Nokkeltall.module.css';

const RADER = [
  ['Omsetning', 'driftsinntekter'],
  ['Driftsresultat', 'driftsresultat'],
  ['Årsresultat', 'aarsresultat'],
  ['Egenkapital', 'egenkapital'],
  ['Sum eiendeler', 'sum_eiendeler'],
];

export default function Nokkeltall({ regnskap, bedriftsnavn }) {
  if (!regnskap || regnskap.length === 0) return null;
  const setning = omsetningSetning(regnskap);
  // Skjul rader der ingen av årene har tall (f.eks. omsetning for små selskaper)
  const synlige = RADER.filter(([, felt]) => regnskap.some(r => r[felt] != null));
  if (synlige.length === 0) return null;

  return (
    <section className={styles.boks} aria-labelledby="nokkeltall-tittel">
      <h2 id="nokkeltall-tittel" className={styles.tittel}>Nøkkeltall</h2>
      {setning && <p className={styles.setning}>{setning}</p>}
      <div className={styles.tabellRamme}>
        <table className={styles.tabell}>
          <caption className={styles.skjult}>Nøkkeltall for {bedriftsnavn}, i norske kroner</caption>
          <thead>
            <tr>
              <th scope="col" />
              {regnskap.map(r => <th key={r.regnskapsaar} scope="col" className={styles.tall}>{r.regnskapsaar}</th>)}
            </tr>
          </thead>
          <tbody>
            {synlige.map(([etikett, felt]) => (
              <tr key={felt}>
                <th scope="row">{etikett}</th>
                {regnskap.map(r => <td key={r.regnskapsaar} className={styles.tall}>{formaterBelop(r[felt])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className={styles.kilde}>
        Kilde: <a href="https://www.brreg.no/produkter-og-tjenester/regnskapsregisteret/" target="_blank" rel="noopener noreferrer">Regnskapsregisteret</a> (Brønnøysundregistrene).
        Tall fra innleverte årsregnskap, i norske kroner. Et regnskap kan være levert etter at tallene her ble hentet.
      </p>
    </section>
  );
}
