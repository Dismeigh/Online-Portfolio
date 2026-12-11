// GET /api/streak -> { show, weeks }: the streaming streak for the home page, only when Dismeigh chose to show it. See lib/streak.js.
import { guard, json } from '../../lib/arcade.js';
import { publicStreak } from '../../lib/streak.js';
export const onRequestGet = guard(async ({ env }) => { const r = json(await publicStreak(env.ARCADE)); r.headers.set('Cache-Control', 'public, max-age=300'); return r; });
