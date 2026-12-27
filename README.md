# Tosder

Plan your own trips, organise them with a group, and share them with other travellers.

Live at https://vengngy-s.github.io/tosder

A static Next.js site on GitHub Pages, with Neon for the database, sign-in, files and live updates.
How it fits together: [docs/architecture.md](docs/architecture.md).

## Run it locally

You need Node.js 22 or later. No keys or accounts are needed: local runs use a separate test backend.

```bash
npm install
npm run dev
```

Checks: `npm run typecheck`, `npm run lint`, `npm test`.

## Publishing

Work on `feature/*` branches and merge into `develop`, then `main`, by pull request.
A pull request into `develop` runs every test, on a computer and an iPhone browser. A release from `develop` to `main` repeats only the quick checks,
and then publishes the site.
