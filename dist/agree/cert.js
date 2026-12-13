// Agreement page: shows the signing certificate and re-checks the fingerprint in this browser (same code as the
// server: /agree/seal.js). Loaded as a classic script before the page's own script so it's listening for 'ag-data'.
(() => {
  const $ = id => document.getElementById(id);
  let seal = null;
  const mod = import('/agree/seal.js');
  async function check(d) {
    const { fingerprint } = await mod;
    const now = await fingerprint(d, d.signed);
    const ok = now === d.signed.seal.hash;
    const r = $('ag-cert-result');
    r.textContent = ok ? '✓ Matches. This is exactly what was signed.' : '✗ Doesn’t match. This agreement was changed after it was signed.';
    r.className = `ag-cert-result ${ok ? 'is-ok' : 'is-bad'}`;
    return ok;
  }
  window.addEventListener('ag-data', async e => {
    const d = e.detail; if (!d?.signed?.seal?.hash) return;  // signed before certificates existed
    seal = d; const s = d.signed.seal, { groups } = await mod;
    const show = (id, v) => { $(id).textContent = v || ''; const t = $(id + '-t'); if (t) { t.hidden = !v; $(id).hidden = !v; } };
    $('ag-cert-name').textContent = d.signed.name;
    $('ag-cert-at').textContent = `${new Date(d.signed.at).toLocaleString([], { dateStyle: 'long', timeStyle: 'long' })} (${d.signed.at})`;
    $('ag-cert-terms').textContent = d.signed.terms?.version || '';
    show('ag-cert-dev', [s.device, s.place].filter(Boolean).join(', '));
    show('ag-cert-net', s.net || '');
    $('ag-cert-hash').textContent = groups(s.hash);
    $('ag-cert').hidden = false;
    check(d);
  });
  document.addEventListener('click', e => { if (e.target.id === 'ag-cert-check' && seal) check(seal); });
})();
