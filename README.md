# certtrack

A tracker for working through a sustainability certification. The standard is split into sections and requirements; team members upload evidence for each requirement, a reviewer approves it or asks for changes, and everyone can see how far along the certification is.

The standard in the demo data ("Green Office Standard") is made up, but modelled on what office sustainability certifications typically ask for: energy baselines, recycling, water tracking, purchasing policies.

**Live demo:** https://certtrack-zeta.vercel.app opens as Olena, a team member. To see the reviewer or admin side, log out and pick one of the [demo accounts](#running-it). The data resets every night.

<p>
  <img src="docs/dashboard.png" alt="Dashboard with overall progress, progress per section and recent activity" width="800" />
</p>
<p>
  <img src="docs/requirement.png" alt="A requirement with its review history" width="395" />
  <img src="docs/requirements.png" alt="The requirement list with filters" width="395" />
</p>

## What it does

- **Members** upload evidence (PDFs, images, spreadsheets) with a note explaining it.
- **Reviewers** work through a queue, oldest first, and approve or request changes with a comment.
- A requirement's status follows its latest submission: not started → in review → approved, or back to the member with changes requested.
- **Admins** add users and change roles.
- The dashboard shows overall progress, progress per section and an activity feed.

## Stack

- **Client:** React 19, TypeScript, React Router, TanStack Query, React Hook Form, Tailwind CSS, Vite
- **Server:** Node.js, Express 5, Prisma 7, PostgreSQL, multer for uploads, JWT sessions (jose)
- **Shared:** zod schemas used by both the forms and the API
- **Tests:** Vitest, Supertest against a real Postgres, Testing Library + MSW, Playwright
- ESLint, Prettier, GitHub Actions, Docker
- **Hosting:** Vercel, Neon Postgres, Vercel Blob for the uploaded files

## Running it

With Docker:

```bash
docker compose up --build
```

Then open http://localhost:4300. The database is seeded with demo data on first start, and you're logged in as the member right away. Log out to use one of the other accounts:

| Email                    | Role     |
| ------------------------ | -------- |
| `member@certtrack.dev`   | Member   |
| `reviewer@certtrack.dev` | Reviewer |
| `admin@certtrack.dev`    | Admin    |

The password for all of them is `certtrack-demo`.

For development (Node 22.12+), with Postgres still in Docker:

```bash
npm install
docker compose up -d db
cp apps/server/.env.example apps/server/.env
npm run db:deploy -w @certtrack/server
npm run db:seed -w @certtrack/server
npm run dev
```

The client runs on http://localhost:5180 and proxies `/api` to the server on port 4300.

### Tests

```bash
npm test               # unit and API tests (needs the db container)
npm run build && npm run test:e2e
npm run lint && npm run typecheck
```

The API tests and the end-to-end tests each have their own database (`certtrack_test`, `certtrack_e2e`), so they never touch the data you're clicking around in.

## How it works

```
apps/client       React app
apps/server       Express API; in production it also serves the built client
packages/shared   zod schemas and API types used by both
e2e/              Playwright tests
```

**Status is derived, not stored.** A requirement has no status column; it comes from its latest submission. There's nothing to keep in sync, and the history is the audit trail.

**One schema per form.** The zod schemas in `packages/shared` validate the login, evidence and review forms in the browser, and the same schemas validate the request bodies on the server, so the two can't drift apart.

**Race conditions.** Two members submitting evidence for the same requirement at the same moment could both pass the "not already in review" check. The submit transaction locks the requirement row (`SELECT … FOR UPDATE`), so the second one waits and then gets a 409. Reviews only update a submission that's still pending, so two reviewers deciding at once can't overwrite each other. Both cases have tests.

**Sessions.** A JWT in an `httpOnly`, `SameSite=Strict` cookie. The user is loaded from the database on every request, so a role change or a removed account applies immediately instead of when the token expires. Login is rate limited, and a wrong email takes as long as a wrong password.

**Uploads.** Files don't go through the submit request. The API hands out one upload URL per file, the browser sends the file there, and the submission then refers to the uploaded files by key. Locally that URL is our own API and the file lands on disk; on Vercel it's a presigned URL for a private Blob store, which only accepts that one file type up to 10 MB. Vercel limits a request body to 4.5 MB, so this is what makes 10 MB files work there. Before accepting a submission the server checks what actually arrived in storage rather than trusting what the browser reported. Keys are random, so nothing the user sends ends up in a file path, and downloads are always sent as attachments, so an uploaded file is never rendered on our origin.

**Four-eyes principle.** Nobody can review their own submission, not even an admin.

## Deployment

The live demo runs on Vercel as one project with two [services](https://vercel.com/docs/services) (`vercel.json`): the built client is served as static files, and the Express app runs as a function under `/api`. Both are on the same domain, so the `SameSite=Strict` cookie keeps working.

- **Database:** Neon Postgres, added through the Vercel integration, which sets `DATABASE_URL`. Migrations run from a machine with `prisma migrate deploy` against the direct (unpooled) URL before a deploy that needs them.
- **Files:** a private Vercel Blob store. `FILE_STORAGE=blob` switches the server to it; the store connection provides the credentials.
- **Other settings:** `JWT_SECRET`, and `CRON_SECRET` for the nightly reset.
- **Demo mode:** `DEMO_MODE=true` logs a visitor without a session in as the demo member (`POST /api/auth/demo`), so the demo opens on the dashboard instead of a login form. Logging out turns that off until the tab is closed, which is how you get to the other accounts. Without the flag the endpoint doesn't exist.
- **Nightly reset:** the demo hands out an admin login, so Vercel Cron calls `/api/cron/reset-demo` every night and the seed data comes back.

## Trade-offs and what I'd do next

- An upload that never becomes part of a submission stays in storage. The demo's nightly reset clears them; a real deployment would need a cleanup job.
- There's no virus scan on uploaded files.
- The file type comes from the type the browser reports (on Blob, from the file extension); checking the file's actual bytes would be stricter.
- The login rate limit is kept in memory. On Vercel that means per function instance, so it's weaker there than it looks; a shared store like Redis would fix that.
- One organisation and one standard. Supporting several would mean an `Organisation` model that scopes everything else.
- No email notifications yet. A reviewer has to open the queue to see new work.
- Session cookies are `Secure` in production, so the app needs HTTPS outside localhost.
