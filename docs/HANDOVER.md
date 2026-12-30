# Hearth Learn: Handover

Written 2026-12-29, for whoever works on this project next. It covers where things stand, what to do first, and where the details are. It links to the other docs instead of repeating them.

**Three things to know first**
1. The live site's database is temporary. Accounts, notes and manuals saved there can disappear at any time. Moving to Neon PostgreSQL is the next big job, and it has not started.
2. Pull request [#78](https://github.com/Simran-Tamrakar7/hearth-learn/pull/78) is finished but not merged. Merge it together with the Neon move (reason below).
3. This repository is public. Never commit passwords, keys or database addresses.

## The project

Hearth Learn is a learning site with testing manuals, notes, trails, a library, AI helpers and an admin area. People sign up, the admin approves them, and the admin gives each person a role and permissions.

| | |
|---|---|
| Live site | https://hearth-learn.vercel.app |
| Code | https://github.com/Simran-Tamrakar7/hearth-learn |
| Hosting | Vercel. Merging to `main` publishes the site. |
| Built with | Next.js 16, React 19, Tailwind 4, Prisma 5, next-auth 4 |
| Database | SQLite, temporary on the live site |
| Email | Resend |
| API reference | `/api-docs` on the site, admin only |

## Where things stand

On 2026-12-29, `main` was at `8b4d7f6`, and that is the version on the live site.

| Pull request | What it did | Status |
|---|---|---|
| [#71](https://github.com/Simran-Tamrakar7/hearth-learn/pull/71), [#73](https://github.com/Simran-Tamrakar7/hearth-learn/pull/73) | Project manual in `docs/Manual/` | Merged |
| [#72](https://github.com/Simran-Tamrakar7/hearth-learn/pull/72) | Safer sign-in, one admin, roles and permissions, API reference, manual levels | Merged |
| [#74](https://github.com/Simran-Tamrakar7/hearth-learn/pull/74) | Sign in by phone or email, account emails, new sign-in pages | Merged |
| [#75](https://github.com/Simran-Tamrakar7/hearth-learn/pull/75) | Manuals saved to the account; fixed new manuals disappearing | Merged |
| [#76](https://github.com/Simran-Tamrakar7/hearth-learn/pull/76) | Shared and private manuals with owners | Merged |
| [#77](https://github.com/Simran-Tamrakar7/hearth-learn/pull/77) | Database guide and how to open the database | Merged |
| [#78](https://github.com/Simran-Tamrakar7/hearth-learn/pull/78) | Signs out people whose account no longer exists; makes the seed script safe | **Open** |

**Why #78 should wait for Neon:** each time the temporary database resets, every account in it is gone. With #78, people are correctly signed out when that happens, so on today's database they would be signed out often. With a permanent database this stops being a problem.

**Until #78 is merged,** `prisma/seed.ts` on `main` has no safety check. It deletes data and creates a demo account. Only run it on a local database you can afford to lose.

## Set up on a new computer

You need Node.js 22.6 or newer, npm and Git. On Windows, use Git Bash.

```bash
git clone https://github.com/Simran-Tamrakar7/hearth-learn.git
cd hearth-learn
npm install
```

Create a file named `.env` in the project folder. Git ignores it, so it stays on your computer.

```
DATABASE_URL="file:<full path to hearth-learn>/prisma/dev.db"
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="<any long random text>"
```

Use the full path with forward slashes, for example `file:C:/code/hearth-learn/prisma/dev.db`. With a short path such as `file:./dev.db`, Prisma creates the database in one folder and the site looks in another, so sign-in and sign-up fail with "Internal server error".

Then create the local database and start the site:

```bash
npx prisma generate
npx prisma db push
npm run dev
```

Open http://localhost:3000. The admin account is created the first time anyone signs in or registers. Its username and starting password are explained in [SETUP_AND_DEPLOYMENT.md](./Manual/SETUP_AND_DEPLOYMENT.md).

## Settings on Vercel

Names only. The values are in Vercel under Project Settings → Environment Variables.

| Name | State | Purpose |
|---|---|---|
| `NEXTAUTH_SECRET` | Added | Protects sign-in sessions. Without it, nobody can sign in. |
| `NEXTAUTH_URL` | Added | Site address, also used in email links |
| `RESEND_API_KEY` | Added, not yet proven with a real email | Sends account emails |
| `EMAIL_FROM` | Added, not yet proven with a real email | Sender address. Its domain must be verified in Resend to reach other people. |
| `SEED_ADMIN_PASSWORD` | Confirm it is set | Starting admin password, 8 or more characters. Set it before real people use the site. |
| `OPENAI_API_KEY` | Confirm it is set | AI features |
| `DATABASE_URL`, `DIRECT_URL` | Later, with Neon | Permanent database |

The full list is in [SETUP_AND_DEPLOYMENT.md](./Manual/SETUP_AND_DEPLOYMENT.md).

## What to do next

1. **Set the admin password.** Add `SEED_ADMIN_PASSWORD` in Vercel if it is missing, redeploy, then check that the admin can sign in with it.
2. **Test the live site.** Sign up with a real email and phone number, approve the account, reset the password, and check that each email arrives.
3. **Move to Neon.** Follow [DATABASE.md, section 6](./Database/DATABASE.md#6-neon-postgresql-migration-planned-not-started). In short:
   - The owner creates a Neon project with a separate test branch.
   - Change the Prisma provider, create the first migration, and replace `prisma db push` in the build with `prisma migrate deploy`.
   - Run all the checks on the test branch. Nothing has been tested on PostgreSQL yet.
   - Merge #78 with it, add the database settings in Vercel, and deploy.
   - Start with an empty database. The temporary one cannot be exported reliably.
4. **Fix the smaller problems**, starting with the local database path described above. The rest are in [KNOWN_ISSUES.md](./Manual/KNOWN_ISSUES.md).

## Decisions for the owner

- **Private manuals:** should every learner be able to create them? Today the admin has to give that permission.
- **Publishing:** should there be a way to turn a private manual into a shared one? Today there is none.
- **Image uploads:** are they needed? Covers and avatars are web links today, and uploads would need file storage.
- **Cleanup:** can the unused database tables, the old `cursor/*` branches and test issue [#58](https://github.com/Simran-Tamrakar7/hearth-learn/issues/58) be removed? Nothing has been deleted.

## Check your work

```bash
npx tsc --noEmit
npm run lint
npx next build
```

Use `npx next build` on Windows. `npm run build` fails there, even from Git Bash, because npm runs its scripts with the Windows command prompt.

Lint reported 42 errors on 2026-12-29, all in code that was already there. Don't add new ones.

For sign-in, roles and manuals, also run `scripts/smoke-auth.sh` and `scripts/check-manual-migration.sh` against a throwaway database, never your own. #78 adds `scripts/check-missing-user.sh`. The steps are in [TESTING_GUIDE.md](./Manual/TESTING_GUIDE.md).

## Rules that prevent damage

- Work on a branch and open a pull request. Merging to `main` changes the live site.
- Never rename manual slugs, chapter ids or browser storage keys. Saved work depends on them.
- Never run the seed script, or an untested migration, on the live database.
- Editing a built-in manual on your own computer rewrites its chapter file. Check `git diff` afterwards.
- Update the docs in the same change as the code.

The full rules are in [AI_INSTRUCTIONS.md](./Manual/AI_INSTRUCTIONS.md).

## Where to read more

| Question | Read |
|---|---|
| How do I use the site? | [USER_MANUAL.md](./Manual/USER_MANUAL.md) |
| Which file do I change? | [MASTER_PROJECT_MANUAL.md](./Manual/MASTER_PROJECT_MANUAL.md) |
| How is it built? | [ARCHITECTURE.md](./Manual/ARCHITECTURE.md) |
| How does each feature work? | [FEATURES_AND_WORKFLOWS.md](./Manual/FEATURES_AND_WORKFLOWS.md) |
| What are the tables and APIs? | [DATABASE_AND_API.md](./Manual/DATABASE_AND_API.md) |
| How do I open the database? | [DATABASE.md, section 8](./Database/DATABASE.md#80-how-to-open-the-database-step-by-step) |
