"use strict";

const express = require("express");
const path = require("path");
const { randomUUID } = require("crypto");
const { Pool } = require("pg");

const app = express();
const port = Number(process.env.PORT) || 3000;
const databaseUrl = process.env.DATABASE_URL;
let pool;
let databaseReady;
const allowedStyles = new Set(["sticky-note", "notepad", "crumpled-page", "notebook-page", "paper-napkin"]);
const allowedTools = new Set(["pencil", "pen", "marker"]);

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

app.get("/api/notes", async (req, res, next) => {
  try {
    const result = await getPool().query(
      `SELECT id, title, body, style, tool, created_at AS "createdAt"
       FROM notes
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
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS notes_created_at_idx ON notes (created_at DESC);
  `);
}

module.exports = app;

if (require.main === module) {
  app.listen(port, () => console.log(`Server listening on port ${port}`));
}
