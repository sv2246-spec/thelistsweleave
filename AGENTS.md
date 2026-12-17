# Repository Guide

## Application

Thelistsweleave is an anonymous collection of personal lists presented as notes, poems, and scraps of writing. The front end is plain HTML, CSS, and JavaScript. Express serves the site and API; PostgreSQL stores submitted notes.

### Pages and interactions

- `public/index.html` is the home page. It uses a full-screen editorial first screen with an introductory statement, **LEAVE YOURS HERE.**, and a notepad image that links to the contribution page. The home, archive, and contribute links stay visible in the header, evenly distributed across the top on desktop and staggered left/center/right on phones. Home introduction copy is left-aligned on phones. Scrolling fades the first-screen copy and transitions the header into the page layout; animated transitions are suppressed with `prefers-reduced-motion`.
- `public/contribute.html` is the note editor. Visitors cycle through five paper styles (Post-it, Notepad, Crumpled, Page, and Napkin) and three writing tools (Pencil, Pen, and Marker). The selected tool supplies the note text color and font. Visitors can enter an optional 80-character title and rich-text list, choose bullet, arrow, or check markers, and cycle selected text through left, center, and right alignment. The editor live-counts words, rejects empty submissions and text beyond 150 words or 3,000 characters, and automatically fits title and body text to the selected paper.
- `public/archive.html` loads the newest 500 notes from PostgreSQL and renders each one's saved paper, tool, formatting, title, and fitted text sizes. Fine-pointer layouts begin with a deterministic, layered pile and offer **EXPLODE VIEW** / **PILE VIEW** toggles for a staggered 3/2/1-column grid. Coarse-pointer layouts begin directly in a spaced grid and hide the toggle. Cards support pointer and keyboard activation and open a native dialog for a larger readable view.

### Visual design

- Keep the scrapbook/editorial look: white backgrounds, black text and outlines, paper textures, handwriting, redaction-style labels, and generous whitespace.
- Keep the three primary navigation links evenly spaced across the desktop header; on phones, stack and stagger them left, center, and right in that order.
- `public/styles.css` contains the shared header and home/contribution layouts plus contribution-specific styles; `public/archive.css` contains the archive card, grid/pile, dialog, and touch-layout styles. `public/home.js`, `contribute.js`, and `archive.js` implement each page's behavior.
- Redaction 35 is used for editorial navigation and labels. Pencil is black with Patrick Hand; Pen is blue (`#176b86`) with Atkinson Hyperlegible; Marker is red (`#b5221e`) with Permanent Marker. The general CSS font stack uses Dotcom with Arial fallback.
- Preserve responsive behavior, 320px minimum width, visible keyboard focus, descriptive image text, native dialog behavior, text-safe rich formatting, and `prefers-reduced-motion` support.
- Update this guide when pages, features, visual direction, or typography change.

## Implementation rules

- Use plain HTML, CSS, and JavaScript. Do not add frameworks, build tools, or application dependencies without a clear need.
- Use relative paths for local pages, stylesheets, scripts, and assets. External URLs are appropriate for intended destinations and the existing font service.
- Use semantic HTML, one `<h1>` per page, descriptive image alt text, keyboard-accessible controls, and sufficient color contrast.
- Keep changes focused and preserve existing interactions unless the requested work requires a change.
- Do not treat contenteditable rich text as HTML to trust: validate and sanitize submissions on the server and render formatting through text-safe DOM operations.
- Use `public/media/` for paper, utensil, and home illustration assets; preserve the existing filenames or update every stylesheet/script reference together.
- Run page checks through the manual scenarios in `TESTING.md` after changing home, editor, or archive behavior.

## Server and data

- `server.js` is the Express entry point and Vercel handler. Static HTML, CSS, JavaScript, and images are in `public/`.
- `DATABASE_URL` configures PostgreSQL. `PORT` is optional; the default is `3000`. `TRUST_PROXY_HOPS` is optional and should match the hosting proxy configuration. Use `PGSSLMODE=require` or the database provider's documented SSL settings when required.
- The app creates the `notes` table and `created_at` index automatically. Database writes use parameterized queries. The API validates note styles and tools, title length, list length and word count, and fitted font sizes; submitted rich text is sanitized before storage.
- `GET /api/notes` returns newest-first cards limited to 500. `POST /api/notes` accepts title, plain body, sanitized `bodyHtml`, style, tool, and optional submitted font sizes. Submission limits are held in process memory and reset when the server restarts.
- Keep credentials in environment variables. Never commit `.env` files or `node_modules`.

## Git workflow

- At the end of each task, commit relevant changes and push to `origin` on `main`.
- Fetch and integrate newer remote commits before pushing; preserve remote work and local user changes.
- Stage only files relevant to the task. Leave unrelated and untracked user files untouched.
- Never use `git reset` or force push.
