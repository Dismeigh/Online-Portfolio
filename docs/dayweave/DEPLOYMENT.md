# DayWeaver — deployment

DayWeaver ships with the Dismeigh site (Cloudflare Pages, deploys on push to `main`). Nothing extra to configure: it uses the site's existing D1 database binding (`ARCADE`), and its tables are created by migration 43 automatically.

1. Push to `main` and wait for the Cloudflare Pages deploy.
2. Dashboard → **DayWeaver** → **Make an invite link** (confirm with Face ID or a code). Open it on your phone and make your account.
3. Make a second invite link and send it to your partner privately. It works once and expires in 72 hours.
4. Each of you: open DayWeaver in Safari → Share → **Add to Home Screen**.

Recovery: Dashboard → DayWeaver → **Reset link** next to a person.
Backups: DayWeaver tables live in the site's D1 database; Cloudflare D1 Time Travel restores the database to an earlier point.
