# certtrack

A tracker for working through a sustainability certification. The standard is split into sections and requirements; team members upload evidence for each requirement, a reviewer approves it or asks for changes, and everyone can see how far along the certification is.

The standard in the demo data ("Green Office Standard") is made up, but modelled on what office sustainability certifications typically ask for: energy baselines, recycling, water tracking, purchasing policies.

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

## Running it

With Docker:

```bash
docker compose up --build
```

Then open http://localhost:4300. The database is seeded with demo data on first start.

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

**Uploads.** Files are stored under random names, so nothing the user sends ends up in a file path. Type, size (10 MB) and count (5) are checked in the browser before uploading and again on the server. If the request fails after the upload, the files are deleted. Downloads are always sent as attachments, so an uploaded file is never rendered on our origin.

**Four-eyes principle.** Nobody can review their own submission, not even an admin.

## Trade-offs and what I'd do next

- Files are stored on local disk. In a real deployment they'd go to S3 or similar, with a virus scan.
- The file type check trusts the MIME type the browser reports; checking the file's actual bytes would be stricter.
- One organisation and one standard. Supporting several would mean an `Organisation` model that scopes everything else.
- No email notifications yet. A reviewer has to open the queue to see new work.
- Session cookies are `Secure` in production, so the app needs HTTPS outside localhost.
