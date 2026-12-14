// Cloudflare Turnstile: a free, privacy-friendly "are you human?" check on the forms that send Dismeigh a message
// (quote, collab and sponsor requests, Ask, recommendations, letters, suggestions, feedback, the Ship's Log).
// Off until BOTH keys are set in Cloudflare (Settings > Variables and Secrets): TURNSTILE_SITE_KEY (public, shown to
// browsers) and TURNSTILE_SECRET (private, server only). With either missing the forms work exactly as before.
// Most visitors never see anything; Cloudflare only shows a checkbox when it isn't sure. No cookies, no tracking.
export const FIELD = 'cfTurnstile';
const VERIFY = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const turnstileOn = env => !!(env?.TURNSTILE_SITE_KEY && env?.TURNSTILE_SECRET);
export const siteKey = env => (turnstileOn(env) ? String(env.TURNSTILE_SITE_KEY) : null);
const FAIL = { error: 'Please finish the quick "are you human?" check, then send again.', field: 'turnstile' };

// Call right after reading the form body. Returns null when the visitor passed (or the check is off), otherwise an
// error object to send back with status 400. Always removes the token from the body so it is never stored.
export async function humanCheck(env, request, body) {
  const token = body && typeof body === 'object' ? body[FIELD] : undefined;
  if (body && typeof body === 'object') delete body[FIELD];
  if (!turnstileOn(env)) return null;
  if (typeof token !== 'string' || !token || token.length > 2048) return FAIL;
  try {
    const form = new FormData();
    form.append('secret', String(env.TURNSTILE_SECRET));
    form.append('response', token);
    const ip = request.headers.get('CF-Connecting-IP'); if (ip) form.append('remoteip', ip);
    const r = await fetch(VERIFY, { method: 'POST', body: form });
    const d = await r.json().catch(() => ({}));
    if (!d.success) return FAIL;
    // The token must have been made on this site, not copied from another site using the same key.
    const bare = h => String(h || '').replace(/^www\./, '');
    if (d.hostname && bare(d.hostname) !== bare(new URL(request.url).hostname)) return FAIL;
    return null;
  } catch {
    // Cloudflare's check itself is down: let the message through rather than lose it (the other spam guards still apply)
    return null;
  }
}
