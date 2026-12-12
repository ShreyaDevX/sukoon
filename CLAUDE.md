# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Sukoon – psychiatrist & patient PWA (portfolio project)

### Stack

Next.js (App Router, TypeScript), Tailwind + shadcn/ui, Supabase (auth, Postgres, RLS),
Recharts, Serwist (PWA), web-push, deployed on Vercel. n8n for reminders.

### Roles

- patient: daily check-in, PHQ-9/GAD-7, side effects, medicines, appointments, crisis button
- psychiatrist: patient list with flags, charts, session notes, prescriptions

### Rules

- Mobile-first for patient pages; desktop dashboard for psychiatrist
- Every table must have Row Level Security; patients only see their own data
- Crisis help (Tele-MANAS 14416) visible on every patient screen
- PHQ-9 item 9 > 0 → show helplines + flag doctor with a fixed rule, never AI
- Fake seed data only, never real patient data
- Calm design: soft colours, no harsh red alerts for patients

### Current phase

Phase 1: Supabase auth + roles (profiles, care_links, RLS, login, redirects, demo accounts)

## Commands

npm is the package manager (`package-lock.json`).

- `npm run dev`: dev server on http://localhost:3000
- `npm run build` / `npm run start`: production build, then serve it
- `npm run lint`: ESLint (flat config). Lint one file with `npx eslint app/page.tsx`
- `npx next typegen && npx tsc --noEmit`: type check. `typegen` comes first because global route types such as `LayoutProps<"/">` are generated into `.next/`

No test runner is set up.

## Architecture

`sukoon` is a Next.js 16 App Router app with React 19, TypeScript and Tailwind CSS 4. The home page and README are still the `create-next-app` starter. The `@/*` import alias maps to the repository root.

### PWA

- `app/sw.ts` is the service worker. `app/serwist/[path]/route.ts` bundles it with esbuild at build time and serves it at `/serwist/sw.js`, and `SerwistProvider` in `app/layout.tsx` registers it.
- The service worker is disabled under `npm run dev`. Test it with `npm run build && npm run start`.
- `/~offline` is the precached fallback for pages that aren't cached.
- Runtime caching is Serwist's `defaultCache`, which also stores pages, API responses and cross-origin requests on the device.

### Rendering and caching (`next.config.ts`)

- `cacheComponents: true`: data fetching is dynamic by default and caching is opt-in with the `use cache` directive (plus `cacheLife` / `cacheTag`). Routes prerender a static shell and stream the dynamic parts.
  - The `runtime` route segment config is not supported.
  - Previous routes stay mounted but hidden (React `<Activity>`) during client navigation, so component state survives navigating away and back, while effects are cleaned up and re-run.
- `partialPrefetching: true`: links prefetch one shared App Shell per route. Content that depends on `params` or `searchParams` loads after navigation unless the link sets `prefetch={true}`.

### Styling

- Tailwind runs through the `@tailwindcss/turbopack` loader in the `turbopack.rules` entry of `next.config.ts`. There is no PostCSS or `tailwind.config` file.
- Theme tokens live in `app/globals.css` under `@theme inline`. Dark mode follows `prefers-color-scheme` through CSS variables.
