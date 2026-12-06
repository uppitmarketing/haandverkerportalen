// components/AdSenseEnhet.jsx
// Én Google AdSense-annonseenhet. Enhets-ID-ene er opprettet i AdSense-kontoen
// (pub-9249383328418004): «HP Display responsiv» og «HP Artikkel» (i artikkel).
//
// - Vises bare i produksjon.
// - Lastes først når enheten nærmer seg skjermen, så den ikke tar tid fra innholdet.
// - Plassen er reservert på forhånd (ingen hopping), og skjules hvis Google ikke har en annonse.
// - Merket «Annonse», som AdSense-reglene krever for at annonser ikke skal forveksles med innhold.
import { useEffect, useRef, useState } from 'react';
import styles from './AdSenseEnhet.module.css';

const KLIENT = 'ca-pub-9249383328418004';
const ENHETER = {
  display: { slot: '3802211186', minHoyde: 250 },
  artikkel: { slot: '8862966171', minHoyde: 250 },
};

export default function AdSenseEnhet({ type = 'display', className = '' }) {
  const boksRef = useRef(null);
  const harSendt = useRef(false);
  const [skjult, setSkjult] = useState(false);
  const enhet = ENHETER[type] || ENHETER.display;
  const iProduksjon = process.env.NODE_ENV === 'production';

  useEffect(() => {
    const boks = boksRef.current;
    if (!iProduksjon || !boks || typeof IntersectionObserver === 'undefined') return;
    const ins = boks.querySelector('ins');
    let tidsavbrudd = null;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || harSendt.current) return;
      harSendt.current = true;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blokkert av annonseblokkerer */ }
      observer.disconnect();
      // Kommer det ingen annonse (blokkert, ikke fylt, eller bare sent), fjern den tomme boksen
      tidsavbrudd = setTimeout(() => {
        if (ins && !ins.querySelector('iframe')) setSkjult(true);
      }, 10000);
    }, { rootMargin: '300px 0px' });
    observer.observe(boks);

    // Ingen annonse å vise: fjern den tomme boksen i stedet for å la den stå som et hull
    const status = ins && new MutationObserver(() => {
      if (ins.getAttribute('data-ad-status') === 'unfilled') setSkjult(true);
    });
    if (ins && status) status.observe(ins, { attributes: true, attributeFilter: ['data-ad-status'] });

    return () => { observer.disconnect(); status?.disconnect(); if (tidsavbrudd) clearTimeout(tidsavbrudd); };
  }, [iProduksjon]);

  if (!iProduksjon || skjult) return null;

  return (
    <aside ref={boksRef} className={`${styles.boks} ${className}`} style={{ minHeight: enhet.minHoyde }} aria-label="Annonse">
      <span className={styles.merke}>Annonse</span>
      <ins
        className="adsbygoogle"
        style={{ display: 'block', textAlign: 'center' }}
        data-ad-client={KLIENT}
        data-ad-slot={enhet.slot}
        {...(type === 'artikkel'
          ? { 'data-ad-layout': 'in-article', 'data-ad-format': 'fluid' }
          // Rektangel (300x250 / 336x280) har best etterspørsel. «auto» med full bredde ga en uvanlig
          // 375x375-størrelse på mobil som ikke ble fylt.
          : { 'data-ad-format': 'rectangle', 'data-full-width-responsive': 'false' })}
      />
    </aside>
  );
}
