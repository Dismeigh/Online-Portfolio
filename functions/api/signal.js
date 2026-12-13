// GET /api/signal: The Signal feed (What's New posts plus automatic entries). ?home=1 -> the homepage's few;
// ?cat=voice -> one category. Public: drafts, scheduled posts and hidden entries never appear. See lib/signal.js.
import { signalFeed, signalSettings, CATEGORIES } from '../../lib/signal.js';
export async function onRequestGet({ env, request }) {
  const q = new URL(request.url).searchParams;
  try {
    if (!env.ARCADE) return Response.json({ items: [], categories: CATEGORIES });
    const cat = Object.hasOwn(CATEGORIES, q.get('cat') || '') ? q.get('cat') : '';
    const limit = q.get('home') ? (await signalSettings(env.ARCADE)).home : 60;
    const { items, categories, home } = await signalFeed(env, { limit, cat, mix: !!q.get('home') });
    return Response.json({ items, categories, home }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch { return Response.json({ items: [], categories: CATEGORIES }, { headers: { 'Cache-Control': 'no-store' } }); }
}
