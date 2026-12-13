// Signing certificate fingerprint for project agreements. The SAME file is used by the server (lib/clients.js, when a
// client signs) and by the agreement page (to re-check it in the client's own browser), so both build the exact same
// text. Changing anything that was signed, even one character, changes the fingerprint.
// Version 1. Never change what goes in here: old certificates must keep checking out. Make a v2 instead.
export const SEAL_FIELDS = ['client', 'service', 'scope', 'price', 'rounds', 'timeline', 'payment', 'extra', 'made'];
const clean = v => String(v ?? '').replace(/\r\n?/g, '\n').normalize('NFC');
export function sealText(d, s) {
  return [
    'Denizen Technologies project agreement, signing certificate v1',
    ...SEAL_FIELDS.map(k => `${k}: ${clean(d?.[k])}`),
    `signed-by: ${clean(s?.name)}`, `signed-at: ${clean(s?.at)}`, `terms-version: ${clean(s?.terms?.version)}`,
  ].join('\n');
}
export async function fingerprint(d, s) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sealText(d, s)));
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}
// For reading aloud or comparing: 8 groups of 8
export const groups = h => String(h || '').match(/.{1,8}/g)?.join(' ') || '';
