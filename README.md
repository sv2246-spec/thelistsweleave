# thelistsweleave

An anonymous archive for the lists people leave behind. The Express app stores notes and reports in PostgreSQL and serves the public archive and a password-protected moderation queue.

## Run the app

Install the dependencies with `npm install`, then start the local server with `npm start`. The site pages can load without a database, but API requests return a diagnostic `503` until these environment variables are configured in the Node host:

- `DATABASE_URL`: PostgreSQL connection string from the managed database.
- `MODERATOR_PASSWORD`: a strong, private password for the moderation queue.
- `MODERATOR_SESSION_SECRET`: at least 32 random bytes, encoded as text, used to sign eight-hour moderator sessions.
- `PORT`: optional; the app uses `3000` when the host does not provide a port.
- `TRUST_PROXY_HOPS`: optional number of trusted reverse proxies in front of the app. Set this only to the count used by the host so IP-based request limits use the forwarded client address safely.

`server.js` exports the Express application for Vercel and starts a local listener only when run directly with `npm start`. Configure the required variables in both Vercel Preview and Production if both environments are used, then redeploy. Static images are stored under `public/media` so Vercel can serve them from its CDN.

For a database host that requires TLS, configure `PGSSLMODE=require` or use its documented SSL settings in `DATABASE_URL`. The database role needs permission to create the tables and indexes on the first API request. The app creates the schema automatically.

Do not commit `.env` files or `node_modules`. Set secrets in the local process environment or the hosting provider's environment-variable settings.

## API

- `GET /api/notes` returns the newest 500 visible notes.
- `POST /api/notes` creates a note with `title`, `body`, `style`, and `tool` fields.
- `POST /api/notes/:noteId/reports` submits a report with a reason and optional details.
- `POST /api/moderation/login` starts a moderator session.
- `GET /api/moderation/reports` returns pending reports and hidden notes for review.
- `POST /api/moderation/notes/:noteId/hide` hides a note and marks its pending reports actioned.
- `POST /api/moderation/notes/:noteId/restore` restores a hidden note.
- `POST /api/moderation/notes/:noteId/dismiss-reports` dismisses pending reports without hiding the note.
- `POST /api/moderation/logout` ends the moderator session.

Open `/moderation.html` to sign in and review the queue. Report reasons are spam or advertising, harmful content, personal information, and other concern. Report details are limited to 500 characters.

Titles are limited to 80 characters. List text is required and limited to 3,000 characters and 150 words. Note styles and writing tools are validated against the available choices on the server. The app rate-limits submissions, reports, and moderator sign-in attempts per client IP; these in-memory limits reset when the process restarts.

Submitted text is stored as plain text and rendered with DOM `textContent`, not interpreted as HTML. SQL values are sent through node-postgres parameterized queries.
