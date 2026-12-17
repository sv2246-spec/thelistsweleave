# thelistsweleave

An anonymous collection of personal lists, notes, and scraps of writing. Visitors can create a note and browse the community archive.

## Site design and features

The site pairs an editorial introduction with a scrapbook-inspired note editor and community archive. Its visual language uses white backgrounds, black type and outlines, paper textures, handwriting, redaction-style labels, and open space.

- **Home (`/`)** presents a full-screen editorial introduction with scroll-responsive copy. The home, ARCHIVE, and CONTRIBUTE links stay visible, spaced evenly across the desktop header and staggered left/center/right on phones. Home introduction copy is left-aligned on phones. **LEAVE YOURS HERE.** and the notepad illustration also open the editor. The header transition is animated unless `prefers-reduced-motion` is enabled.
- **Contribute (`/contribute.html`)** lets visitors choose one of five papers: Post-it, Notepad, Crumpled, Page, or Napkin. A pencil, pen, or marker selection changes the text color and handwriting font. The editor supports an optional title, rich list text, bullet/arrow/check markers, and left/center/right alignment. It live-counts words, keeps text inside the selected paper by fitting font sizes, and limits titles to 80 characters, lists to 150 words, and list text to 3,000 characters.
- **Archive (`/archive.html`)** loads the newest 500 saved notes and preserves each one's paper, tool, formatting, and fitted text sizes. Fine-pointer devices start with a deterministic layered pile and can switch to an **EXPLODE VIEW** staggered grid; coarse-pointer devices start in a spaced touch-friendly grid and hide the toggle. Each card supports keyboard and pointer activation and opens in a readable native dialog.

Redaction 35 styles editorial navigation and labels. Pencil uses black Patrick Hand text, Pen uses blue (`#176b86`) Atkinson Hyperlegible text, and Marker uses red (`#b5221e`) Permanent Marker text. The general CSS font stack uses Dotcom with Arial fallback. Home and contribution styles are in `public/styles.css`; the archive uses `public/archive.css`.

## Run the app

Install dependencies with `npm install`, then start the local server with `npm start`. The pages can load without a database, but API requests return a diagnostic `503` until the Node process has a `DATABASE_URL` configured.

- `DATABASE_URL`: PostgreSQL connection string.
- `PORT`: optional listening port; defaults to `3000`.
- `TRUST_PROXY_HOPS`: optional number of trusted reverse proxies. Set this to the host's actual proxy count so IP-based submission limits use the forwarded client address safely.
- `PGSSLMODE=require`: use this when the database provider requires TLS, or follow that provider's documented SSL configuration.

`server.js` exports the Express application for Vercel and starts a local listener when run directly with `npm start`. Configure required environment variables in Vercel Preview and Production when both environments are used, then redeploy. The database schema and indexes are created automatically on the first API request; the database role needs permission to create them. Static files and images are served from `public/`.

Keep secrets in the local process environment or hosting provider settings. Do not commit `.env` files or `node_modules`.

## API

- `GET /api/notes` returns the newest 500 notes.
- `POST /api/notes` creates a note with `title`, `body`, `style`, and `tool`. Optional `bodyHtml` stores sanitized formatting; `titleFontSize` and `bodyFontSize` preserve fitted editor sizes for archive viewing.

The server validates allowed styles and tools, titles up to 80 characters, non-empty list text up to 3,000 characters and 150 words, and fitted font sizes. Submission rate limits are stored in process memory and reset when the server restarts. SQL values use parameterized queries. Rich text is sanitized before storage and rendered as text-safe DOM content.

## Test scenarios

See [TESTING.md](TESTING.md) for 12 browser scenarios covering responsive home navigation, scroll and reduced-motion behavior, note and tool cycling, formatting, validation, submission persistence, archive display, dialog keyboard support, and coarse-pointer layouts. The recorded test results are marked **Pass**.
