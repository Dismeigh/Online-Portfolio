// Dashboard search (Ctrl+K). GET ?q= -> { q, results:[{kind,title,text,tab,focus,ckey?,index?}] }. Signed-in only. See lib/search.js.
import { adminOnly, noStore } from '../../../lib/admin.js';
import { search } from '../../../lib/search.js';
export const onRequestGet = adminOnly(async ({ env, request }) => {
  const url = new URL(request.url);
  return noStore(await search(env, url.searchParams.get('q'), url.origin));
});
