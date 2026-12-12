# CivicPulse

CivicPulse is a MERN application for reporting public issues and tracking their
resolution. The repository follows the reference project's separate
`Frontend` (React/Vite) and `Backend` (Express/Mongoose) layout. It uses
CommonJS route/controller modules on the backend, React Router on the frontend,
and Supertest with Node's built-in test runner for API tests.

## Requirements

- Node.js 20.19 or newer
- npm
- MongoDB Community Server

## Local setup

From the project root, copy the example files only when local environment files
do not already exist. Keep existing `.env` files; do not overwrite local
credentials.

```powershell
if (-not (Test-Path Backend\.env)) { Copy-Item Backend\.env.example Backend\.env }
if (-not (Test-Path Frontend\.env)) { Copy-Item Frontend\.env.example Frontend\.env }
```

In `Backend\.env`, set `MONGO_URI` and generate a private `JWT_SECRET` of at
least 32 random bytes:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

For a local MongoDB installation, use
`MONGO_URI=mongodb://127.0.0.1:27017/civicpulse`.

### Cloudinary image uploads

Create a Cloudinary account and copy its cloud name, API key, and API secret
from the Cloudinary dashboard into `Backend\.env`:

```text
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
```

Keep these credentials server-side; do not put them in `Frontend\.env` or
commit them. Restart the backend after configuring them. Text-only complaints
continue to work without Cloudinary credentials, but an image upload returns
`503` until Cloudinary is configured. Uploads use authenticated Cloudinary
requests; the application does not return a mock success response.

### Gemini AI features

Configure `GEMINI_API_KEY` and `GEMINI_MODEL` in `Backend\.env`. The model name
is explicit configuration rather than a model hard-coded in application code;
choose a currently supported Gemini `generateContent` model for your API key.
Both values remain server-side and must never be placed in `Frontend\.env`.
The local workspace currently has the variable names but does not have a
configured Gemini key or model, so live AI calls return an explicit service
unavailable response until those settings are supplied.

On complaint submission the backend stores a pending AI state, then requests
structured text classification and, when complaint photos exist, image
observations from Gemini. Image bytes are retrieved from the complaint's
Cloudinary public ID over HTTPS, resized, size-limited, signature-checked, and
sent from the backend. Model output is schema-validated before it is stored.
The citizen-submitted category remains unchanged until an administrator
reviews the suggestion. AI never rejects complaints. Image interpretations
and possible description mismatches are explicitly unverified.

AI endpoints:

- `POST /api/ai/assist` — authenticated citizen writing help: suggested title
  and description, category explanation, and details the citizen may want to
  add. The citizen must choose whether to apply suggestions and submit.
- `POST /api/complaints` — also runs AI analysis after the complaint is saved;
  analysis failure does not discard or reject a citizen's report.
- `POST /api/admin/complaints/:id/analyze` — admin-only analysis/retry.
- `PATCH /api/admin/complaints/:id/ai-review` — admin-only review/override of
  category, priority, and department; records reviewer and timeline history.
- `GET /api/admin/ai/insights` — admin-only analysis counts, category and
  department distributions, recent analyses, high/critical cases, possible
  image mismatches, and generated recommendations from MongoDB records.

Install dependencies and run the backend and frontend in separate terminals:

```powershell
Set-Location Backend
npm install
npm run dev
```

```powershell
Set-Location Frontend
npm install
npm run dev
```

Open the Vite URL (normally `http://localhost:5173`). The backend requires a
valid JWT secret and connects to MongoDB when `MONGO_URI` is set. Without a
database, the health check remains available and authentication endpoints
return `503`; a failed configured database connection prevents startup.

## Initial administrator

Public registration creates citizen accounts only. To create the first
administrator, set `ADMIN_NAME`, `ADMIN_EMAIL`, and a unique `ADMIN_PASSWORD`
of at least 16 characters in `Backend\.env`, then run:

```powershell
Set-Location Backend
npm run seed:admin
```

The seed script refuses to create another administrator once one exists.
Remove `ADMIN_PASSWORD` from the environment file after seeding. An
administrator can create officer accounts from the admin dashboard.

## Phase 2 authentication

- `POST /api/auth/register` creates and signs in a citizen.
- `POST /api/auth/login` authenticates a citizen, administrator, or officer.
- `POST /api/auth/logout` clears the HTTP-only cookie and revokes existing
  tokens for that account.
- `GET /api/auth/me` returns the authenticated account.
- `POST /api/admin/officers` creates an officer and is administrator-only.

The JWT is never returned in API JSON or stored by the frontend in
`localStorage`. Local cookies use `HttpOnly` and `SameSite=Lax`; production
cookies are `Secure` and `SameSite=None` for credentialed cross-origin use.

## Phase 3 complaint management

Citizens can submit complaints, search and filter their own history, and view
complaint details, tracking status, and an append-only timeline. Administrators
can search/filter all complaints, inspect details and database-backed status
counts, and review new submissions. Complaint IDs use a yearly sequence in the
human-readable `CP-YYYY-NNNNNN` format; MongoDB ObjectIds remain internal.

Implemented endpoints:

- `POST /api/complaints` — authenticated citizen complaint submission.
- `GET /api/complaints/my` and `GET /api/complaints` — the authenticated
  citizen's complaint list.
- `GET /api/complaints/:id` — citizen-owned complaint details; an officer can
  read only a complaint assigned to them.
- `GET /api/admin/complaints` and `GET /api/admin/complaints/:id` — admin-only
  complaint queue and detail.
- `PATCH /api/admin/complaints/:id/status` — admin review of a submitted
  complaint, with a timeline entry for each accepted transition.

List endpoints support pagination, search, category/status filters, and date
ranges. Complaint creation validates all required fields and sets citizen,
priority, status, and initial timeline server-side.

## Phase 4 image uploads

Complaint submissions accept optional multipart image fields named `images`.
JPEG, PNG, and WEBP are supported, up to 5 MB each and 5 reported images per
complaint; assigned officers can upload up to 5 separate resolution images.
The backend validates file signatures, uploads through Cloudinary, and stores
the returned secure URL and public ID in MongoDB. Citizens can add more images
to their own complaint using `POST /api/complaints/:id/images`, subject to the
same five-image total.

- `POST /api/complaints` — JSON as before, or multipart fields plus up to five
  `images` files.
- `POST /api/complaints/:id/images` — append images to the authenticated
  citizen's own complaint.
- `POST /api/complaints/:id/resolution-images` — append resolution images for
  an officer assigned to that complaint. Phase 5 connects this API to the
  officer case workspace.

Complaint details show reported and resolution photos in separate responsive
galleries. The server provides no client-facing image deletion endpoint;
Cloudinary credentials and deletion operations remain server-side.

The backend tests exercise a real Cloudinary upload and MongoDB metadata when
credentials are configured. Without credentials, the integration upload is
skipped and a separate test verifies that image upload returns an explicit
`503` instead of claiming success.

## Phase 5 admin and officer workflows

Administrators can view live citizen/complaint totals, status and monthly
charts, recent activity, officer workload and resolution counts, search/filter/
sort the complaint queue, assign or reassign reports, and manage officer and
citizen accounts. Deactivated users lose existing sessions and cannot create
new sessions. Officers see only their own assignments, including citizen
details, descriptions, locations and uploaded images; they can update case
status, add timestamped progress notes and upload resolution evidence.
Assignment, status changes and notes are recorded in the complaint timeline
with timestamps and the responsible user. Citizens continue to see their own
complaints and receive updated status history.

Socket.IO uses the existing HTTP-only JWT cookie, checks the current user and
session version, enforces the configured client origin, and joins only private
user/role rooms. Assignment and complaint-update events refresh relevant
dashboards and complaint views and show an in-app notice.

Admin-only endpoints:

- `GET /api/admin/dashboard` — MongoDB-backed totals, status/monthly series,
  recent activity, and officer workloads.
- `GET /api/admin/officers`, `POST /api/admin/officers`, and
  `PATCH /api/admin/officers/:id` — list, create, update, activate, or
  deactivate officers.
- `GET /api/admin/citizens` and `PATCH /api/admin/citizens/:id/status` — search
  and manage citizen accounts.
- `PATCH /api/admin/complaints/:id/assign` — assign/reassign to an active
  officer and record the assignment.
- `GET /api/admin/complaints`, `GET /api/admin/complaints/:id`, and
  `PATCH /api/admin/complaints/:id/status` — search/review and track all cases.

Officer-only endpoints:

- `GET /api/officer/dashboard` and `GET /api/officer/complaints` — assigned
  counts and the officer's own filtered complaint list.
- `PATCH /api/officer/complaints/:id/status` — perform an allowed status
  transition with an optional progress note.
- `POST /api/officer/complaints/:id/notes` — append a progress note without
  changing status.
- `POST /api/complaints/:id/resolution-images` — add resolution photos to an
  assigned complaint.

The existing citizen-owned `GET /api/complaints/:id` details/tracking views
refresh on relevant real-time updates. Notifications are persisted in
MongoDB, scoped to the recipient account, and available from the header bell.
Unread counts, history, individual/all read state, and admin announcements
are supported. The socket uses private user rooms for notification delivery.

## Phase 8 SLA and resolution verification

Every new complaint stores submission/assignment timestamps, a server-calculated
resolution deadline, and an SLA state. Default deadlines use category plus
priority and severity; administrators can set deployment-specific hour values
with `SLA_POLICY_JSON`, for example:

```text
SLA_POLICY_JSON={"categories":{"Water Supply":48},"priorities":{"Critical":12},"severities":{"High":48}}
```

The backend validates this JSON at startup. A background monitor updates active
and approaching deadlines every minute; the admin-only `/admin/sla` API returns
active, approaching, overdue, resolved-within-SLA and breach statistics plus
department/officer performance. No deadline countdown is trusted from the
browser.

When an officer submits resolution notes, the case moves to `Awaiting
Verification`; an optional evidence image remains available. The citizen can
confirm or dispute it. Disputed resolutions are reviewed by an administrator,
who can approve or reopen the case. Each decision is timestamped in the
complaint timeline and recorded with the responsible account.

Phase 8 endpoints:

- `GET /api/admin/sla` — admin-only SLA monitoring and performance data.
- `PATCH /api/complaints/:id/verification` — citizen-owned confirmation or
  dispute of an awaiting resolution.
- `PATCH /api/admin/complaints/:id/verification` — admin-only review of a
  disputed resolution, with approve/reopen actions.
- `GET /api/notifications`, `GET /api/notifications/unread-count`,
  `PATCH /api/notifications/:id/read`, and
  `PATCH /api/notifications/read-all` — authenticated recipient inbox.
- `POST /api/admin/announcements` — admin-only, role-targeted announcement.

## Phase 9 English and Tamil support

The interface defaults to English and provides a language selector for English
and Tamil. Anonymous selections are saved in browser storage; authenticated
selections are also persisted on the user account and restored from the
authenticated session. Complaint records store the selected `language` and
preserve the original citizen text. Gemini prompts request summaries and
assistance in that complaint language when configured.

- `PATCH /api/auth/language` — authenticated account language preference
  (`en` or `ta`).
- Complaint submission accepts an optional validated `language` field and
  defaults older clients to English.

## Phase 10 AI assistant and public civic portal

The floating assistant provides Gemini-backed general platform guidance. It
does not claim to be an official government source and returns an explicit
service-unavailable error when Gemini is not configured. Complaint tracking
uses database records directly and is restricted to the authenticated citizen
who owns the complaint. Public portal statistics contain aggregate counts only;
public responses do not include citizen identifiers, contact data, addresses,
or private complaint details.

- `POST /api/ai/chat` — validated, rate-limited general assistant conversation.
- `GET /api/ai/track/:complaintId` — authenticated citizen-owned tracking data.
- `GET /api/public/summary` and `GET /api/public/announcements` — public,
  privacy-limited portal data.
- `POST /api/admin/public-announcements`,
  `GET /api/admin/public-announcements`, and
  `PATCH /api/admin/public-announcements/:id` — create, list, publish, and
  unpublish notices for the public portal.

## Phase 11 analytics, reports, and deployment preparation

The admin analytics page uses MongoDB aggregation pipelines for date-filtered
complaint trends, categories, priorities, AI severity, departments, officers,
resolution timing, SLA compliance, and citizen verification. The weekly trend
uses the backend ISO-week aggregation and responds to the selected date range.
Admin-only CSV and PDF exports are available for complaints, departments,
officers, SLA, and resolutions. Complaint exports omit citizen contact details
and precise addresses; CSV cells are escaped and formula-prefixed values are
neutralized. CSV exports cap at 50,000 rows. PDF exports cap at 10,000 rows,
include the report title, generation date, selected date range, table headings,
and page numbers, and set `X-Report-Truncated: true` when more rows are
available.

- `GET /api/admin/analytics?from=YYYY-MM-DD&to=YYYY-MM-DD`
- `GET /api/admin/reports/{complaints,departments,officers,sla,resolutions}?format=csv`
- `GET /api/admin/reports/{complaints,departments,officers,sla,resolutions}?format=pdf`
- `GET /api/health` is the liveness endpoint;
  `GET /api/health/ready` returns `503` until MongoDB is configured and
  connected.

`render.yaml` provides an optional Render Blueprint for the API and static
frontend. It is a deployment template only; the application has not been
deployed and no external resources are created by this repository. For
production:

1. Provision MongoDB Atlas and create a database user with only the required
   database permissions. Restrict Atlas network access to the hosting
   provider's supported egress addresses.
2. Set the API service's `MONGO_URI`, `JWT_SECRET` (at least 32 random bytes),
   `CLIENT_URL` (the frontend origin only), and `NODE_ENV=production`.
3. Configure Cloudinary's three server-side credentials for image upload and
   `GEMINI_API_KEY` plus a currently supported `GEMINI_MODEL` for AI features.
   Leave Gemini values unset if unavailable; AI routes report an explicit
   configuration error rather than simulating responses.
4. Set frontend `VITE_API_URL` to the deployed API origin ending in `/api` and
   `VITE_SOCKET_URL` to the deployed API origin. Use HTTPS for both.
5. Deploy the backend and frontend from the Blueprint or equivalent providers,
   set `CLIENT_URL` to the exact frontend origin, and verify
   `/api/health/ready`, sign-in, a complaint workflow, and the production
   frontend build.
6. Run `npm run seed:admin` once with protected seed credentials from a secure
   deployment shell, then remove `ADMIN_PASSWORD`.

PDFKit is used for PDF generation. It can embed Latin text, but it does not
perform the complex-script shaping required for correct Tamil rendering.
Tamil characters in report cells are therefore replaced with a clear
`[Tamil text unavailable in PDF]` placeholder rather than producing corrupted
text. Do not configure Gemini secrets in `Frontend/.env`; Vite variables are
public build-time values.

## Checks

Backend tests use dedicated `civicpulse_phase2_test`,
`civicpulse_phase5_test`, `civicpulse_phase6_test`,
`civicpulse_phase7_test`, `civicpulse_phase8_test`,
`civicpulse_phase9_test`, `civicpulse_phase10_test`, and
`civicpulse_phase11_test` databases by default. Set the matching
`CIVICPULSE_*_TEST_MONGO_URI` variable to use another test database.

```powershell
Set-Location Backend
npm test
```

```powershell
Set-Location Frontend
npm run build
```

Live Gemini text, image, and chat responses require a configured server-side
`GEMINI_API_KEY` and `GEMINI_MODEL`; credentials are not present in the
development environment, so live Gemini behavior has not been verified.
Cloudinary uploads and image analysis also require valid server credentials.
The deployment template, MongoDB Atlas connection, production CORS/cookie
behavior, and external hosting have not been live-verified.
