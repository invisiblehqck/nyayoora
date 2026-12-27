# Booking site
Needs Node 22.13+ and a host with a persistent disk (not static hosting). Serve over HTTPS only.

    ADMIN_PASSWORD='12+ characters' node server.js

- Site `/`, booking `/book`, admin `/admin`.
- Optional: `PORT`, `DB_PATH`, `TRUST_PROXY=1` (only behind a hosting proxy that sets X-Forwarded-For). Hours, breaks and holidays are in `config.json` (Monday to Saturday, 10:00 to 20:00).
- Back up `data.db`; it holds client details.

## Content
Articles are written and published in `/admin` under Articles; only Published ones are public. `content/insights.json` is no longer used.
FAQ answers: `content/faq.json`. Articles: `content/insights.json`, a list such as
`[{"title":"","category":"Legal Awareness","date":"YYYY-MM-DD","summary":"","body":""}]`
Categories: Legal Updates, Important Judgments, Case Analysis, Legal Awareness, Practical Legal Guidance. Publish only checked material.

## Backend
Run tests with `npm test`. The database upgrades itself on start; back up `data.db` first. Old rows are copied to `appointments`, and the old table stays as `appt_legacy` until you delete it.

| Method and path | Access |
|---|---|
| GET /api/config, /api/days?month=YYYY-MM, /api/slots?date=YYYY-MM-DD | Public |
| POST /api/book | Public, 10 per 15 minutes |
| POST /api/lookup {ref, phone} | Public, 10 per 15 minutes |
| GET /api/admin/appointments and /:id | Admin |
| PATCH /api/admin/appointments/:id/status | Admin |
| POST /api/admin/appointments/:id/cancel and /reschedule | Admin |

## Admin dashboard
Sign in at `/admin` with `ADMIN_PASSWORD`. Sessions last 8 hours and end when the server restarts. Use HTTPS; on `localhost` the cookie also works over HTTP. Availability saved in the dashboard is stored in the database and overrides `config.json`. Admin APIs now use the session cookie, not Basic auth.

## Email notifications
Copy `.env.example` to `.env`, fill it in and run `npm start`. You need a Resend account and a domain verified there for `MAIL_FROM`.
Sent: new request (to the advocate), acknowledgement, confirmation, cancellation, rescheduling, and a reminder 24 hours before confirmed or rescheduled appointments (only while the server is running).
"Accepted" means the provider took the email, not that it reached the inbox. Failures are retried up to 5 times. Events that happen while email is not configured are recorded and never sent later.

## Backups
`npm run backup` writes a checked copy to `backups/` (or `BACKUP_DIR`). Schedule it on the host and keep a copy elsewhere; it holds client details. To restore, stop the server, replace `data.db` with a copy and delete `data.db-wal` and `data.db-shm` if present.
