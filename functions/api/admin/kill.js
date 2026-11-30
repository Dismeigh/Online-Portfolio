// Dashboard: pause switches. GET -> { switches: { key: { label, on } } }; POST { log: true, ... } (the full set of paused features).
import { adminOnly, noStore } from '../../../lib/admin.js';
import { SWITCHES, killSwitches, saveKill } from '../../../lib/kill.js';
const out = v => ({ switches: Object.fromEntries(Object.entries(SWITCHES).map(([k, s]) => [k, { label: s.label, on: !!v[k] }])) });
export const onRequestGet = adminOnly(async ({ env }) => noStore(out(await killSwitches(env.ARCADE, true))));
export const onRequestPost = adminOnly(async ({ env, request }) => noStore(out(await saveKill(env.ARCADE, await request.json().catch(() => ({}))))));
