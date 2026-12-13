// Sections that stay hidden until Dismeigh fills them in from the dashboard. The menu, footer, ship map and search
// carry their links with `data-when="<key>" hidden`; app.js asks /api/livepages and only then shows them.
//   gear: Captain's Quarters (switched on, with at least one item)    transmissions: at least one post is out
import { gearOn } from './content.js';
import { transmissionsLive } from './transmissions.js';
export async function livePages(env) {
  if (!env.ARCADE) return { gear: false, transmissions: false };
  const [gear, transmissions] = await Promise.all([gearOn(env.ARCADE).catch(() => false), transmissionsLive(env.ARCADE).catch(() => false)]);
  return { gear, transmissions };
}
