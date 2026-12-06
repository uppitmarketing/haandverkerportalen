// regnskap_sync.js – henter nøkkeltall fra Regnskapsregisteret (åpne data, NLOD) for
// aktive bedrifter og lagrer de siste årene i tabellen regnskap.
//
// Kilde: https://data.brreg.no/regnskapsregisteret/regnskap/{orgnr}
// Miljøvariabler:
//   SUPABASE_URL, SUPABASE_KEY   (service-nøkkel for skriving; anon holder for DRY_RUN)
//   DRY_RUN=1                    skriver ut et utvalg uten å lagre noe
//   GRENSE=500                   maks antall bedrifter å sjekke i denne kjøringen
//   MAKS_ALDER_DAGER=30          sjekk på nytt etter så mange dager (standard 30)
import { createClient } from '@supabase/supabase-js';
import ws from 'ws';
import fetch from 'node-fetch';

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, { realtime: { transport: ws } });

const DRY_RUN = process.env.DRY_RUN === '1';
const GRENSE = process.env.GRENSE ? parseInt(process.env.GRENSE, 10) : Infinity;
const MAKS_ALDER_DAGER = parseInt(process.env.MAKS_ALDER_DAGER || '30', 10);
const API = 'https://data.brreg.no/regnskapsregisteret/regnskap';
const USER_AGENT = 'HaandverkerPortalen-sync (+https://haandverkerportalen.no/om-oss)';
const PARALLELT = 4;
const PAUSE_MS = 100;
const ANTALL_AAR = 3;          // lagrer de siste årene
const MAKS_FEILRATE = 0.1;     // avbryt hvis over 10 % av kallene feiler

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function hentSider(bygg) {
  const rader = [];
  let fra = 0;
  while (true) {
    const { data, error } = await bygg().range(fra, fra + 999);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rader.push(...data);
    fra += data.length;
  }
  return rader;
}

async function hentKandidater() {
  const aktive = await hentSider(() => supabase
    .from('bedrifter').select('organisasjonsnummer').eq('er_aktiv', true).order('organisasjonsnummer'));
  let status = [];
  try {
    status = await hentSider(() => supabase
      .from('regnskap_status').select('organisasjonsnummer, sjekket').order('organisasjonsnummer'));
  } catch (err) {
    if (!DRY_RUN) throw err; // i tørrkjøring kan tabellen mangle
    console.warn('regnskap_status finnes ikke ennå – behandler alle som usjekket.');
  }
  const sjekket = new Map(status.map(s => [s.organisasjonsnummer, new Date(s.sjekket).getTime()]));
  const grense = Date.now() - MAKS_ALDER_DAGER * 24 * 3600 * 1000;
  const trenger = aktive.map(b => b.organisasjonsnummer).filter(o => !sjekket.has(o) || sjekket.get(o) < grense);
  // aldri sjekkede først, deretter de eldste
  trenger.sort((a, b) => (sjekket.get(a) ?? 0) - (sjekket.get(b) ?? 0));
  if (DRY_RUN) trenger.sort(() => Math.random() - 0.5); // tilfeldig utvalg i tørrkjøring
  return { antallAktive: aktive.length, kandidater: trenger.slice(0, GRENSE) };
}

// Henter regnskap for én bedrift. Returnerer { aar: [...] } eller { feil: true }.
async function hentRegnskap(orgnr) {
  for (let forsok = 0; forsok < 3; forsok++) {
    try {
      const res = await fetch(`${API}/${orgnr}`, { headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' } });
      if (res.status === 404) return { aar: [] };
      if (res.ok) {
        const json = await res.json();
        return { aar: Array.isArray(json) ? json : [] };
      }
    } catch { /* prøv igjen */ }
    await sleep(500 * (forsok + 1));
  }
  return { feil: true };
}

const tall = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Velger ett regnskap per år (foretrekker selskapsregnskap fremfor konsern) og plukker ut nøkkeltallene.
function tilRader(orgnr, regnskaper) {
  const perAar = new Map();
  for (const r of regnskaper) {
    const til = r.regnskapsperiode?.tilDato;
    const aar = til ? parseInt(til.slice(0, 4), 10) : null;
    if (!aar || r.valuta !== 'NOK') continue;
    const eksisterende = perAar.get(aar);
    if (!eksisterende || (eksisterende.regnskapstype !== 'SELSKAP' && r.regnskapstype === 'SELSKAP')) perAar.set(aar, r);
  }
  return [...perAar.entries()]
    .sort((a, b) => b[0] - a[0])
    .slice(0, ANTALL_AAR)
    .map(([aar, r]) => ({
      organisasjonsnummer: orgnr,
      regnskapsaar: aar,
      fra_dato: r.regnskapsperiode?.fraDato || null,
      til_dato: r.regnskapsperiode?.tilDato || null,
      regnskapstype: r.regnskapstype || null,
      valuta: r.valuta || null,
      driftsinntekter: tall(r.resultatregnskapResultat?.driftsresultat?.driftsinntekter?.sumDriftsinntekter),
      driftsresultat: tall(r.resultatregnskapResultat?.driftsresultat?.driftsresultat),
      aarsresultat: tall(r.resultatregnskapResultat?.aarsresultat),
      egenkapital: tall(r.egenkapitalGjeld?.egenkapital?.sumEgenkapital),
      sum_eiendeler: tall(r.eiendeler?.sumEiendeler),
      hentet: new Date().toISOString(),
    }));
}

const mill = (n) => (n == null ? '–' : `${(n / 1e6).toFixed(1)} mill.`);

async function lagre(tabell, rader, konflikt) {
  for (let i = 0; i < rader.length; i += 500) {
    const { error } = await supabase.from(tabell).upsert(rader.slice(i, i + 500), { onConflict: konflikt });
    if (error) throw error;
  }
}

async function main() {
  console.log(`📊 Regnskapssynk${DRY_RUN ? ' (TØRRKJØRING)' : ''} – ${new Date().toISOString()}`);
  const { antallAktive, kandidater } = await hentKandidater();
  console.log(`${antallAktive} aktive bedrifter, ${kandidater.length} skal sjekkes i denne kjøringen.`);

  const kø = [...kandidater];
  const alleRader = [];
  const statusRader = [];
  let feil = 0, utenRegnskap = 0, medRegnskap = 0, medOmsetning = 0, ferdige = 0;
  const eksempler = [];
  let avbrutt = false;

  async function jobb() {
    while (kø.length && !avbrutt) {
      const orgnr = kø.shift();
      const svar = await hentRegnskap(orgnr);
      ferdige++;
      if (svar.feil) {
        feil++;
        if (ferdige >= 100 && feil / ferdige > MAKS_FEILRATE) avbrutt = true;
      } else {
        const rader = tilRader(orgnr, svar.aar);
        alleRader.push(...rader);
        statusRader.push({ organisasjonsnummer: orgnr, sjekket: new Date().toISOString(), antall_aar: rader.length });
        if (rader.length === 0) utenRegnskap++;
        else {
          medRegnskap++;
          if (rader[0].driftsinntekter != null) medOmsetning++;
          if (eksempler.length < 12) eksempler.push(rader);
        }
      }
      if (ferdige % 500 === 0) console.log(`  … ${ferdige} sjekket (${feil} feil)`);
      await sleep(PAUSE_MS);
    }
  }
  await Promise.all(Array.from({ length: PARALLELT }, jobb));

  if (avbrutt) throw new Error(`For mange feil (${feil} av ${ferdige}) – avbryter uten å lagre noe`);

  console.log(`\nSjekket ${ferdige}: ${medRegnskap} med regnskap (${medOmsetning} med omsetning), ${utenRegnskap} uten, ${feil} feil.`);
  if (DRY_RUN) {
    console.log('\nEksempler (nyeste år først):');
    for (const rader of eksempler) {
      const [s, ...eldre] = rader;
      console.log(`  ${s.organisasjonsnummer}  ${s.regnskapsaar}: omsetning ${mill(s.driftsinntekter)}, driftsres. ${mill(s.driftsresultat)}, årsres. ${mill(s.aarsresultat)}, EK ${mill(s.egenkapital)}, eiendeler ${mill(s.sum_eiendeler)}${eldre.length ? `  (+${eldre.length} eldre år)` : ''}`);
    }
    console.log('\nTØRRKJØRING: ingenting lagret.');
    return;
  }

  await lagre('regnskap', alleRader, 'organisasjonsnummer,regnskapsaar');
  await lagre('regnskap_status', statusRader, 'organisasjonsnummer');
  console.log(`Lagret ${alleRader.length} regnskapsrader for ${medRegnskap} bedrifter.`);
}

main().catch(err => { console.error('Fatal:', err); process.exit(1); });
