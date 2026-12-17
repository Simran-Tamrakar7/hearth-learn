# Hearth Learn

Learning cabin at [hearth-learn.vercel.app](https://hearth-learn.vercel.app). Each page’s copy lives in that page’s folder (`src/app/<url>/`). Docs: [docs/Manual/](docs/Manual/MASTER_PROJECT_MANUAL.md).

## Docs

All documentation is in **[docs/Manual/](docs/Manual/MASTER_PROJECT_MANUAL.md)**:

- [User manual](docs/Manual/USER_MANUAL.md) ([HTML](docs/Manual/USER_MANUAL.html)) — for people using the site
- [Master project manual](docs/Manual/MASTER_PROJECT_MANUAL.md) — for developers and AI assistants
- API docs: sign in as `admin` and open `/api-docs` (Swagger)

## Run locally

```bash
npm install
npx prisma generate
npm run dev
```

Details: [docs/Manual/SETUP_AND_DEPLOYMENT.md](docs/Manual/SETUP_AND_DEPLOYMENT.md).
