# Setup and Deployment

## Prerequisites
Node.js 20+ (`@types/node ^20`; `--experimental-strip-types` checks need Node ≥ 22.6) and npm. On Windows, use Git Bash for the `.sh` checks. `npm run build` uses POSIX `export` and needs WSL there; `npx next build` works everywhere.

## Local setup
```bash
git clone https://github.com/Simran-Tamrakar7/hearth-learn.git
cd hearth-learn
npm install
# create .env (see below)
npx prisma db push      # create SQLite tables
npx prisma generate
SEED_CONFIRM=yes npx tsx prisma/seed.ts  # optional, local only, DESTRUCTIVE: wipes DB, loads admin + demo users + 8 trails (no prisma.seed key, so `prisma db seed` won't work)
npm run dev             # http://localhost:3000
```

## Environment variables (`.env`, gitignored)
| Var | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | no | Default `file:./dev.db`; on Vercel `file:/tmp/hearth.db` |
| `NEXTAUTH_SECRET` | **yes in prod** | JWT signing. If unset in production, sign-in is disabled (fail closed). Locally a dev-only value is used |
| `SEED_ADMIN_PASSWORD` | no | Overrides the `admin` account's initial password (8+ chars). Default is `admin` (owner decision). On Vercel the DB resets on cold start, so the account is recreated with this value each time |
| `SEED_CONFIRM` / `SEED_DEMO_PASSWORD` | no, local only | `yes` lets the destructive seed run; the password (8+ chars) lets the demo account sign in. Never set in Vercel |
| `NEXTAUTH_URL` | yes in prod | Base URL; also used in email links |
| `OPENAI_API_KEY` | for AI | Coach, CV, quiz, Life Lab, manual generation |
| `RESEND_API_KEY` | prod | All account emails (signup received, approved/rejected, access updated, reset code, password changed). Without it emails are only logged; locally reset codes are also returned as `devCode`. In production the reset page then fails with 503 |
| `EMAIL_FROM` | no | From header. Must be a domain verified in Resend, otherwise Resend only delivers to your own address |
| `ADMIN_NOTIFY_EMAIL` | no | A real inbox that gets a heads-up for each new signup (the `admin` username has no mailbox) |
| `PHONE_DEFAULT_COUNTRY_CODE` | no | Country code added to phone numbers typed without one. Default `977` (Nepal). The UI hint text says +977 |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | no | Google button hidden unless both set. Redirect URI: `{NEXTAUTH_URL}/api/auth/callback/google` |

Minimal local `.env`:
```
DATABASE_URL="file:<full path to hearth-learn>/prisma/dev.db"   # absolute, forward slashes
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="<any long random string>"
```
(Other `process.env.*` names found in `src/` such as `QA_DB_URL`, `TOKEN_A`, `CYPRESS_BASE_URL` appear only inside manual chapter code samples — not app config.)

## Scripts
| Command | Does |
|---|---|
| `npm run dev` | Next dev server (also regenerates the Next block in `AGENTS.md`) |
| `npm run build` | sets default `DATABASE_URL`, `prisma generate`, `prisma db push`, `next build` |
| `npm start` | serve production build |
| `npm run lint` | ESLint |

## Deployment (Vercel)
- Git-push deploys (`vercel.json` → `deploymentEnabled`).
- Set env vars in Vercel project settings.
- SQLite on Vercel: `next.config.ts` traces `prisma/dev.db` into the bundle; `databaseUrl.ts` copies it to `/tmp/hearth.db` on cold start. **Data written in production is per-instance and lost on redeploy/cold start.** A persistent DB (e.g. Postgres/Turso) needs a provider change in `schema.prisma` — not done.
- `prisma/dev.db` is gitignored (`*.db`). `npm run build` runs `prisma db push`, which creates an **empty, unseeded** `prisma/dev.db` that is then bundled. So production starts with no users; the `admin` account is created by `ensureSeedAdmin()` (`src/lib/auth.ts`) on the first sign-in or registration. Full database guide and the planned Neon PostgreSQL move: [`docs/Database/DATABASE.md`](../Database/DATABASE.md).
- `/api/manuals/chapter` cannot write on Vercel (read-only FS).

## Troubleshooting
| Symptom | Fix |
|---|---|
| `The table main.User does not exist` / sign-up returns 500 on a new computer | `DATABASE_URL` is a relative path. Prisma CLI reads it from `prisma/`, the app from the project folder, so they use two different files. Use an absolute path, then run `npx prisma db push` again |
| `SQLITE_CANTOPEN` | Relative `file:` URL resolved against wrong cwd — `databaseUrl.ts` absolutises it; check `DATABASE_URL` |
| `Error 401: invalid_client` (Google) | Client id missing/mismatched for this origin |
| Forgot-password never arrives | `RESEND_API_KEY` / `EMAIL_FROM` domain not configured |
| AI returns fallback / 503 | `OPENAI_API_KEY` missing, or user lacks `canUseAI` |
| Login loops to `/login?pending=1` | Account `PENDING` — approve in `/admin` |
| Nobody can sign in on production | `NEXTAUTH_SECRET` missing in Vercel env |
| `admin` can't sign in | Username `admin`, password `admin` (or `SEED_ADMIN_PASSWORD`). If the password was changed in a persistent DB, use that one |
| Stale manual TOC after catalog change | Bump the manual's `*_TOC_VERSION` |
| `npm run build` fails on Windows (`'export' is not recognized`) | Run `npx prisma generate`, `npx prisma db push`, `npx next build` instead, or use WSL. Git Bash alone does not help: npm runs scripts with `cmd.exe` |
| TS build error `contentMarkdown` missing | Chapter records require `contentMarkdown` on the topic-block path |
