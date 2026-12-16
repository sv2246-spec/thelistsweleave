# thelistsweleave

An anonymous archive for the lists people leave behind. The Express app stores notes in PostgreSQL and serves the public archive.

## Run the app

Install the dependencies with `npm install`, then start the local server with `npm start`. The site pages can load without a database, but API requests return a diagnostic `503` until these environment variables are configured in the Node host:

- `DATABASE_URL`: PostgreSQL connection string from the managed database.
- `PORT`: optional; the app uses `3000` when the host does not provide a port.
- `TRUST_PROXY_HOPS`: optional number of trusted reverse proxies in front of the app. Set this only to the count used by the host so IP-based request limits use the forwarded client address safely.

`server.js` exports the Express application for Vercel and starts a local listener only when run directly with `npm start`. Configure the required variables in both Vercel Preview and Production if both environments are used, then redeploy. Static images are stored under `public/media` so Vercel can serve them from its CDN.

For a database host that requires TLS, configure `PGSSLMODE=require` or use its documented SSL settings in `DATABASE_URL`. The database role needs permission to create the tables and indexes on the first API request. The app creates the schema automatically.

Do not commit `.env` files or `node_modules`. Set secrets in the local process environment or the hosting provider's environment-variable settings.

## API

- `GET /api/notes` returns the newest 500 notes.
- `POST /api/notes` creates a note with `title`, `body`, `style`, and `tool` fields; optional `bodyHtml` stores sanitized text formatting, and `titleFontSize` / `bodyFontSize` preserve the editor's fitted sizes for full-size archive viewing.

Titles are limited to 80 characters. List text is required and limited to 3,000 characters and 150 words. Note styles and writing tools are validated against the available choices on the server. The app rate-limits submissions per client IP; these in-memory limits reset when the process restarts.

Submitted text is stored as plain text and rendered with DOM `textContent`, not interpreted as HTML. SQL values are sent through node-postgres parameterized queries.
