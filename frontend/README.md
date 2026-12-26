# RecruitFlow AI — Frontend

React 19 + TypeScript + Vite + Tailwind + React Router + TanStack Query + Zustand +
Radix + Framer Motion. Premium dark UI, desktop sidebar + mobile bottom nav,
installable PWA (manifest + service worker + icons).

## Run

```bash
npm install
npm run dev        # http://localhost:5174  (host 0.0.0.0)
npm run build      # tsc + vite build -> dist/
npm run preview    # preview the production build on :5174
```

## Backend / standalone demo mode

- Real API first: `VITE_API_URL` (see `.env.example`), default `http://localhost:9080`.
- If the gateway is unreachable (network error, timeout, 502–504), every screen
  transparently falls back to a **local demo engine** (`src/lib/demo.ts`): seeded
  jobs, candidates, pipeline, notifications and analytics in `localStorage`, with
  full CRUD, kanban stage moves, decisions and a deterministic local matching scorer.
  The header badge always shows **Live API** vs **Local demo data**.
- Demo logins (prefilled, one-click on the login page):
  - HR: `demo@recruitflow.ai` / `demo1234`
  - Candidate: `candidate@recruitflow.ai` / `candidate1234` (seeded profile,
    resume and two live applications)
  With the backend up, real credentials get a real session; the demo accounts
  prefer a real backend session and fall back to the local demo personas.
  Candidate signup also works standalone — accounts created while the backend
  is down live in the demo store and sign in against it.

## AI provider

Matching is **Gemini-powered server-side** — the Gemini API key lives only in the
backend environment, never in this frontend or any `VITE_*` variable. If the backend
reports a local-fallback provider (response header / per-match `aiProvider`), or the
app is running on demo data, the UI labels it **"AI: local fallback"** instead of
claiming Gemini.

Architecture note: event-driven outbox + cache design, Kafka/Redis-ready.

## Screens

- `/` Dashboard — KPI cards, pipeline funnel, activity + skills charts, top of pipeline, roles
- `/jobs` Jobs — search/filter, create/edit/delete, status management
- `/jobs/:id` Job detail — Gemini shortlist, exceptions, audit trail, enrichment approval, edit/delete
- `/pipeline` Kanban — Applied → Screening → Shortlisted → Interview → Offer → Hired (drag or arrows),
  plus the **Candidate applications** section (portal applications with status + note updates
  that sync to the pipeline and the candidate's timeline)
- `/matching` AI Matching — pick a role, scores + reasoning + concerns, provider indicator
- `/candidates` Candidates — CRUD + search + source filters + seed
- `/notifications` Notifications — unread filter, mark read / mark all read
- `/login` Login — HR / Candidate role tabs, real auth or one-click demo for either persona
- `/careers` Public careers — search/filter open roles, no login required
- `/careers/:id` Public role detail — apply CTA (candidate login redirect with return path)
- `/candidate/login`, `/candidate/signup` Candidate auth
- `/candidate` Candidate dashboard — stats, profile strength, recent applications, recommendations
- `/candidate/jobs` Browse jobs — search/location/sort by skill match, apply dialog with resume
- `/candidate/applications` My applications — stage progress, timeline, AI summary, withdraw / re-apply
- `/candidate/profile` Profile & resume — skills editor, completeness, resume upload

Role routing is enforced both ways: candidates cannot open HR pages and HR
cannot open candidate pages (each bounces to its own home); `/careers` is public.
In demo mode both personas share one local store — applying as a candidate adds
them to HR Candidates (source: Applied via portal), Pipeline, Matches and
Notifications, and HR pipeline moves / decisions / status updates flow back onto
the candidate's application timeline. Duplicate applications are blocked;
withdrawing then re-applying revives the same application.

## PWA

`public/manifest.webmanifest`, `public/sw.js` (app-shell cache, offline navigation
fallback; API calls never cached), icons in `public/icons/` (192/512/maskable/apple-touch).
The service worker registers in production builds; an Install button appears when the
browser offers `beforeinstallprompt`.
