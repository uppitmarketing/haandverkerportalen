// lib/regnskapTekst.js
// Formatering og nøytral tekst for regnskapstall. Vi viser tallene som de er levert,
// uten vurderinger («dårlig», «risikabel» osv.) - bare størrelse og endring.
const kr = new Intl.NumberFormat('nb-NO', { maximumFractionDigits: 0 });
const mill = new Intl.NumberFormat('nb-NO', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

// 30069595 -> «30,1 mill. kr», 608134 -> «608 134 kr», null -> «–»
export function formaterBelop(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '–';
  const v = Number(n);
  if (Math.abs(v) >= 1_000_000) return `${mill.format(v / 1_000_000)} mill. kr`;
  return `${kr.format(v)} kr`;
}

// Én setning om omsetningen, bare når den finnes. Sammenligner med forrige regnskapsår hvis det er med.
export function omsetningSetning(rader) {
  const [siste, forrige] = rader;
  if (!siste || siste.driftsinntekter == null) return null;
  const tekst = `Omsetningen var ${formaterBelop(siste.driftsinntekter)} i ${siste.regnskapsaar}`;
  if (forrige && forrige.regnskapsaar === siste.regnskapsaar - 1 && forrige.driftsinntekter > 0 && siste.driftsinntekter >= 0) {
    const endring = Math.round(((siste.driftsinntekter - forrige.driftsinntekter) / forrige.driftsinntekter) * 100);
    if (endring === 0) return `${tekst}, omtrent som i ${forrige.regnskapsaar}.`;
    return `${tekst}, ${endring > 0 ? 'opp' : 'ned'} ${Math.abs(endring)} % fra ${forrige.regnskapsaar}.`;
  }
  return `${tekst}.`;
}
