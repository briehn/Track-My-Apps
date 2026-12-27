# Track My Apps

Track My Apps is a private job application tracker. See what closes today, who to follow up with and what you discussed last time. All core tracking works without AI.

## Live Application

**[Open Track My Apps](https://trackmyapps.dev)**

The images below show the local Folio build with fictional records. The hosted version may differ.

![Agenda showing a deadline today, an overdue contact and current application totals](public/screenshots/dashboard.png)

## Features

- **Private workspace** — Google sign-in and account-scoped application data.
- **Application tracking** — Save roles, update statuses, add notes and dates, then archive or remove applications. Restore an archived job to its previous stage or choose a different stage after reviewing its dates.
- **Networking workspace** — Use deterministic public-search suggestions for each saved role, manually save relevant contacts, and track outreach status and contact-specific follow-ups.
- **Agenda** — See deadlines, job reminders and contact follow-ups together. Jump to the next deadline, check paused dates or open any of the six current status counts. Schedule, reschedule, remove or complete reminders independently.
- **Flexible job views** — Browse active or archived applications in card or table layouts, with search, filters, sorting, and inline status/archive/delete actions. See pending filter changes before applying them and return to the selected role after editing.
- **Imports and exports** — Map and correct a CSV or review up to 20 job URLs at a time. Exact URL matches stay skipped. Compare roles with the same employer and title before choosing to save them separately. Retry unresolved URLs independently. CSV exports the full active or archived view. XLSX exports the filtered list in its current order.
- **Career profile and résumé intake** — Save a partial profile, review suggestions from saved text or a TXT, DOCX or PDF résumé, and discard private edits before saving.
- **Contextual AI tools** — Analyze saved job descriptions, compare them with a profile, and generate interview-preparation guidance with per-user usage limits.

Single and bulk URL import support Greenhouse, Lever, Gem, Rippling ATS, Dover, 4 Day Week, Y Combinator Work at a Startup, and public pages with supported `JobPosting` JSON-LD.

## Product Showcase

[Landing page](public/screenshots/landing.png) · [Sign in](public/screenshots/sign-in.png) · [Jobs table](public/screenshots/jobs-table.png) · [Phone agenda](public/screenshots/agenda-phone.png)

| Jobs workspace | Import review |
| --- | --- |
| ![Jobs workspace in card view](public/screenshots/jobs-list.png) | ![CSV import validation preview](public/screenshots/csv_import.png) |

| Job details | Profile suggestions |
| --- | --- |
| ![Job details with separate reminders and a named contact](public/screenshots/job-detail.png) | ![AI-generated profile suggestions ready for review](public/screenshots/profile_extraction.png) |

## Tech Stack

- Next.js App Router, React, TypeScript, Tailwind CSS
- Prisma and PostgreSQL
- Auth.js (NextAuth) with Google OAuth and database sessions
- OpenAI, Zod, Vitest
- Upstash Redis for distributed sign-in and URL import rate limiting when configured

## Engineering

The server scopes private queries to the signed-in account. Import previews let people correct incomplete records before saving. PostgreSQL reserves capacity before a paid AI request so concurrent requests compete for the same allowance. Saved analysis shows whether the description still matches its source. Profile matches and interview prep stay available while switching tabs or collapsing guidance on the same job. Leaving or reloading clears those reports.

## Further reading

- [Local setup and testing](docs/architecture.md#local-development) · [Architecture and workflows](docs/architecture.md) · [Data ownership and quotas](docs/schema.md)
- [Product scope](PROJECT_PLAN.md) · [Open work](docs/roadmap.md) · [Build history](docs/build-log.md)
