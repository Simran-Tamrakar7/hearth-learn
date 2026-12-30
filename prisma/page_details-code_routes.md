# Database (not a page)

| File | What |
|---|---|
| `schema.prisma` | models (User prefs/lastActive, ManualHighlight reviewLater, LifeLabAttempt, SiteConfig, ShowcaseItem portfolio fields, PasswordResetToken code/session, …) |
| `seed.ts` | admin, demo user + 8 Prisma trails (deletes existing data; local only) |
| `seedGuard.ts` | rules that stop the seed outside a confirmed local database |

Pages that **read** this: `/notes`, `/profile`, `/dashboard`, `/showcase-wall`, `/admin`, `/life-simulator` attempts, `/manuals/[slug]` highlights. Manuals catalog listing does **not** use Prisma. Manual **content** (parts/chapters) stays in `_content`, shared globally.
