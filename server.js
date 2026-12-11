"use strict";

const express = require("express");
const path = require("path");
const { createHmac, randomUUID, timingSafeEqual } = require("crypto");
const { Pool } = require("pg");

const app = express();
const port = Number(process.env.PORT) || 3000;
const databaseUrl = process.env.DATABASE_URL;
const moderatorPassword = process.env.MODERATOR_PASSWORD;
const moderatorSessionSecret = process.env.MODERATOR_SESSION_SECRET;
let pool;
let databaseReady;
const sessionCookieName = "moderator_session";
const sessionDurationMs = 8 * 60 * 60 * 1000;
const allowedStyles = new Set(["sticky-note", "notepad", "crumpled-page", "notebook-page", "paper-napkin"]);
const allowedTools = new Set(["pencil", "pen", "marker"]);
const allowedReportReasons = new Set(["spam", "harmful", "personal-information", "other"]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const trustProxyHops = process.env.TRUST_PROXY_HOPS;
if (trustProxyHops && /^\d+$/.test(trustProxyHops)) app.set("trust proxy", Number(trustProxyHops));

function getPool() {
  if (!databaseUrl) throw new Error("DATABASE_URL is not configured.");
  if (!pool) {
    pool = new Pool({
      connectionString: databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000
    });
    pool.on("error", (error) => console.error("Unexpected PostgreSQL pool error:", error));
  }
  return pool;
}

app.use(express.json({ limit: "16kb", strict: true }));
app.use(express.static(path.join(__dirname, "public")));

async function ensureDatabase(req, res, next) {
  if (!databaseUrl) return res.status(503).json({ error: "Server configuration is incomplete: DATABASE_URL is not set." });
  if (req.originalUrl.startsWith("/api/moderation")) {
    if (!moderatorPassword || Buffer.byteLength(moderatorPassword) < 16) {
      return res.status(503).json({ error: "Moderator access is not configured." });
    }
    if (!moderatorSessionSecret || Buffer.byteLength(moderatorSessionSecret) < 32) {
      return res.status(503).json({ error: "Moderator access is not configured." });
    }
  }

  try {
    if (!databaseReady) {
      databaseReady = initializeDatabase().catch((error) => {
        databaseReady = undefined;
        throw error;
      });
    }
    await databaseReady;
    next();
  } catch (error) {
    console.error("Database initialization failed:", error);
    res.status(503).json({ error: "The database is unavailable. Check DATABASE_URL and database access." });
  }
}

app.use("/api", ensureDatabase);

const rateBuckets = new Map();
function rateLimit({ limit, windowMs, message }) {
  let nextSweep = 0;
  return (req, res, next) => {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [key, bucket] of rateBuckets) {
        if (bucket.resetAt <= now) rateBuckets.delete(key);
      }
      nextSweep = now + windowMs;
    }

    const key = `${req.ip || req.socket.remoteAddress || "unknown"}:${message}`;
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    if (bucket.count >= limit) {
      res.set("Retry-After", String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
      return res.status(429).json({ error: message });
    }
    bucket.count += 1;
    next();
  };
}

const limitSubmissions = rateLimit({ limit: 10, windowMs: 60 * 60 * 1000, message: "Submission limit reached. Please try again later." });
const limitReports = rateLimit({ limit: 20, windowMs: 60 * 60 * 1000, message: "Report limit reached. Please try again later." });
const limitLogins = rateLimit({ limit: 10, windowMs: 15 * 60 * 1000, message: "Too many sign-in attempts. Please try again later." });

function countWords(value) {
  return (value.match(/[\p{L}\p{N}]+(?:['’\u002d][\p{L}\p{N}]+)*/gu) || []).length;
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseNote(payload) {
  if (!isRecord(payload)) return { error: "Submit a valid list." };
  if (payload.title !== undefined && typeof payload.title !== "string") return { error: "Title must be text." };
  if (typeof payload.body !== "string") return { error: "List text is required." };
  if (payload.style !== undefined && typeof payload.style !== "string") return { error: "Choose a valid note style." };
  if (payload.tool !== undefined && typeof payload.tool !== "string") return { error: "Choose a valid writing utensil." };

  const title = (payload.title || "").trim();
  const body = payload.body.trim();
  const style = payload.style || "notepad";
  const tool = payload.tool || "pen";
  if (title.includes("\u0000") || body.includes("\u0000")) return { error: "Text cannot contain null characters." };
  if (title.length > 80) return { error: "Titles must be 80 characters or fewer." };
  if (!body) return { error: "List text is required." };
  if (body.length > 3000) return { error: "Lists must be 3,000 characters or fewer." };
  if (countWords(body) > 150) return { error: "Lists can contain up to 150 words." };
  if (!allowedStyles.has(style)) return { error: "Choose a valid note style." };
  if (!allowedTools.has(tool)) return { error: "Choose a valid writing utensil." };
  return { value: { title, body, style, tool } };
}

function parseReport(payload) {
  if (!isRecord(payload)) return { error: "Submit a valid report." };
  if (typeof payload.reason !== "string" || !allowedReportReasons.has(payload.reason)) {
    return { error: "Choose a valid report reason." };
  }
  if (payload.details !== undefined && typeof payload.details !== "string") return { error: "Report details must be text." };
  const details = (payload.details || "").trim();
  if (details.includes("\u0000")) return { error: "Report details cannot contain null characters." };
  if (details.length > 500) return { error: "Report details must be 500 characters or fewer." };
  return { value: { reason: payload.reason, details } };
}

function constantTimeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function signSession(expiresAt) {
  return createHmac("sha256", moderatorSessionSecret).update(String(expiresAt)).digest("base64url");
}

function getCookie(req, cookieName) {
  for (const part of (req.headers.cookie || "").split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === cookieName) {
      try {
        return decodeURIComponent(value.join("="));
      } catch {
        return "";
      }
    }
  }
  return "";
}

function moderatorIsAuthenticated(req) {
  const [expiresAt, signature, extra] = getCookie(req, sessionCookieName).split(".");
  if (!expiresAt || !signature || extra || !/^\d+$/.test(expiresAt) || Number(expiresAt) <= Date.now()) return false;
  return constantTimeEqual(signature, signSession(expiresAt));
}

function requireModerator(req, res, next) {
  if (!moderatorIsAuthenticated(req)) return res.status(401).json({ error: "Moderator sign-in required." });
  next();
}

function requireSameOrigin(req, res, next) {
  const origin = req.get("origin");
  if (!origin) return next();
  try {
    if (new URL(origin).host !== req.get("host")) return res.status(403).json({ error: "This request is not allowed." });
  } catch {
    return res.status(403).json({ error: "This request is not allowed." });
  }
  next();
}

function setModeratorCookie(req, res, token, maxAgeSeconds) {
  const secure = req.secure || process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `${sessionCookieName}=${encodeURIComponent(token)}; Path=/api/moderation; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure}`);
}

async function runNoteModeration(noteId, action) {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const hidden = action === "hide";
    const result = await client.query(
      "UPDATE notes SET is_hidden = $2 WHERE id = $1 RETURNING id",
      [noteId, hidden]
    );
    if (!result.rowCount) {
      await client.query("ROLLBACK");
      return false;
    }
    if (hidden) {
      await client.query(
        "UPDATE reports SET status = 'actioned' WHERE note_id = $1 AND status = 'pending'",
        [noteId]
      );
    }
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

app.get("/api/notes", async (req, res, next) => {
  try {
    const result = await getPool().query(
      `SELECT id, title, body, style, tool, created_at AS "createdAt"
       FROM notes
       WHERE is_hidden = FALSE
       ORDER BY created_at DESC
       LIMIT 500`
    );
    res.json({ notes: result.rows });
  } catch (error) {
    next(error);
  }
});

app.post("/api/notes", limitSubmissions, async (req, res, next) => {
  const parsed = parseNote(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const { title, body, style, tool } = parsed.value;
    const result = await getPool().query(
      `INSERT INTO notes (id, title, body, style, tool)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, body, style, tool, created_at AS "createdAt"`,
      [randomUUID(), title, body, style, tool]
    );
    res.status(201).json({ note: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

app.post("/api/notes/:noteId/reports", limitReports, async (req, res, next) => {
  if (!uuidPattern.test(req.params.noteId)) return res.status(404).json({ error: "List not found." });
  const parsed = parseReport(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const exists = await getPool().query("SELECT id FROM notes WHERE id = $1 AND is_hidden = FALSE", [req.params.noteId]);
    if (!exists.rowCount) return res.status(404).json({ error: "List not found." });
    const result = await getPool().query(
      `INSERT INTO reports (id, note_id, reason, details)
       VALUES ($1, $2, $3, $4)
       RETURNING id, note_id AS "noteId", reason, details, created_at AS "createdAt", status`,
      [randomUUID(), req.params.noteId, parsed.value.reason, parsed.value.details]
    );
    res.status(201).json({ report: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

app.post("/api/moderation/login", requireSameOrigin, limitLogins, (req, res) => {
  if (!isRecord(req.body) || typeof req.body.password !== "string" || !constantTimeEqual(req.body.password, moderatorPassword)) {
    return res.status(401).json({ error: "The moderator password is incorrect." });
  }
  const expiresAt = Date.now() + sessionDurationMs;
  setModeratorCookie(req, res, `${expiresAt}.${signSession(expiresAt)}`, sessionDurationMs / 1000);
  res.json({ authenticated: true });
});

app.post("/api/moderation/logout", requireSameOrigin, (req, res) => {
  setModeratorCookie(req, res, "", 0);
  res.json({ authenticated: false });
});

app.get("/api/moderation/reports", requireModerator, async (req, res, next) => {
  try {
    const result = await getPool().query(
      `SELECT
         jsonb_build_object(
           'id', n.id,
           'title', n.title,
           'body', n.body,
           'style', n.style,
           'tool', n.tool,
           'createdAt', n.created_at,
           'isHidden', n.is_hidden
         ) AS note,
         COALESCE(
           jsonb_agg(
             jsonb_build_object(
               'id', r.id,
               'reason', r.reason,
               'details', r.details,
               'createdAt', r.created_at,
               'status', r.status
             ) ORDER BY r.created_at DESC
           ) FILTER (WHERE r.id IS NOT NULL),
           '[]'::jsonb
         ) AS reports,
         MAX(r.created_at) FILTER (WHERE r.status = 'pending') AS last_report_at
       FROM notes n
       LEFT JOIN reports r ON r.note_id = n.id
       WHERE n.is_hidden = TRUE OR EXISTS (
         SELECT 1 FROM reports pending WHERE pending.note_id = n.id AND pending.status = 'pending'
       )
       GROUP BY n.id
       ORDER BY COALESCE(MAX(r.created_at) FILTER (WHERE r.status = 'pending'), n.created_at) DESC
       LIMIT 250`
    );
    res.json({ items: result.rows });
  } catch (error) {
    next(error);
  }
});

app.post("/api/moderation/notes/:noteId/hide", requireSameOrigin, requireModerator, async (req, res, next) => {
  if (!uuidPattern.test(req.params.noteId)) return res.status(404).json({ error: "List not found." });
  try {
    if (!(await runNoteModeration(req.params.noteId, "hide"))) return res.status(404).json({ error: "List not found." });
    res.json({ hidden: true });
  } catch (error) {
    next(error);
  }
});

app.post("/api/moderation/notes/:noteId/restore", requireSameOrigin, requireModerator, async (req, res, next) => {
  if (!uuidPattern.test(req.params.noteId)) return res.status(404).json({ error: "List not found." });
  try {
    if (!(await runNoteModeration(req.params.noteId, "restore"))) return res.status(404).json({ error: "List not found." });
    res.json({ hidden: false });
  } catch (error) {
    next(error);
  }
});

app.post("/api/moderation/notes/:noteId/dismiss-reports", requireSameOrigin, requireModerator, async (req, res, next) => {
  if (!uuidPattern.test(req.params.noteId)) return res.status(404).json({ error: "List not found." });
  try {
    const result = await getPool().query(
      "UPDATE reports SET status = 'dismissed' WHERE note_id = $1 AND status = 'pending' RETURNING id",
      [req.params.noteId]
    );
    res.json({ dismissed: result.rowCount });
  } catch (error) {
    next(error);
  }
});

app.use("/api", (req, res) => res.status(404).json({ error: "API route not found." }));

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error.type === "entity.too.large") return res.status(413).json({ error: "Request body is too large." });
  if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
    return res.status(400).json({ error: "Request body must be valid JSON." });
  }
  console.error("Request failed:", error);
  res.status(500).json({ error: "The request could not be completed." });
});

async function initializeDatabase() {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS notes (
      id UUID PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      style TEXT NOT NULL CHECK (style IN ('sticky-note', 'notepad', 'crumpled-page', 'notebook-page', 'paper-napkin')),
      tool TEXT NOT NULL CHECK (tool IN ('pencil', 'pen', 'marker')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      is_hidden BOOLEAN NOT NULL DEFAULT FALSE
    );
    ALTER TABLE notes ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT FALSE;
    CREATE TABLE IF NOT EXISTS reports (
      id UUID PRIMARY KEY,
      note_id UUID NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
      reason TEXT NOT NULL CHECK (reason IN ('spam', 'harmful', 'personal-information', 'other')),
      details TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dismissed', 'actioned'))
    );
    CREATE INDEX IF NOT EXISTS reports_note_status_created_idx ON reports (note_id, status, created_at DESC);
    CREATE INDEX IF NOT EXISTS notes_created_at_idx ON notes (created_at DESC);
  `);
}

module.exports = app;

if (require.main === module) {
  app.listen(port, () => console.log(`Server listening on port ${port}`));
}
