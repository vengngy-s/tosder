# Tosder

Plan your own trips, organise them with a group, and share them with other travellers.

Next.js, TypeScript, Tailwind CSS, Neon PostgreSQL (Drizzle), Clerk, Cloudinary and Pusher, hosted on Vercel.

**Status:** Phase 1 of 9 (foundation). See [docs/architecture.md](docs/architecture.md).

## Run it locally

You need Node.js 22 or later.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in the keys. Each group says where to find them.
3. `npm run db:migrate`
4. `npm run dev`, then open http://localhost:3000

Open `/setup` to see which keys are still missing.

| Command | Purpose |
|---|---|
| `npm run typecheck`, `npm run lint`, `npm test` | Checks. Tests need no accounts or database |
| `npm run build` | Production build |
| `npm run db:generate` | Create a migration after editing `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |

## Branches

Work on `feature/*` or `fix/*` branches from `develop`. Merge into `develop`, then `main`, by pull request.

## Deploy to Vercel

1. In Vercel, import this repository.
2. In the project's **Storage** tab, add **Neon** (Singapore). Then add **Clerk** from the Marketplace. Vercel fills in their keys.
3. Redeploy. Each production build applies pending database migrations first.

`/api/health` shows which services are connected. It never shows keys.
`main` deploys to production; other branches get previews, which don't change the database structure.
Clerk's production mode needs a domain you own. Its development keys are for testing only.
