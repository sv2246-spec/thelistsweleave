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

app.use(express.json({ limit: "64kb", strict: true }));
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

function decodeHtmlText(value) {
  return value.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|#39);/gi, (entity, code) => {
    const lowered = code.toLowerCase();
    if (lowered === "amp") return "&";
    if (lowered === "lt") return "<";
    if (lowered === "gt") return ">";
    if (lowered === "quot") return '"';
    if (lowered === "apos" || lowered === "#39") return "'";
    const numeric = lowered.startsWith("#x") ? parseInt(lowered.slice(2), 16) : Number(lowered.slice(1));
    try {
      return Number.isInteger(numeric) && numeric > 0 && numeric <= 0x10ffff ? String.fromCodePoint(numeric) : entity;
    } catch {
      return entity;
    }
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function sanitizeRichBody(markup) {
  const tags = [];
  const html = [];
  let text = "";
  const tokens = markup.match(/<[^>]*>|[^<]+|</g) || [];

  function addLineBreak() {
    if (text && !text.endsWith("\n")) text += "\n";
  }

  function closeTopTag() {
    const tag = tags.pop();
    if (!tag) return;
    html.push(`</${tag}>`);
    if (tag === "div" || tag === "li") addLineBreak();
  }

  for (const token of tokens) {
    if (!token.startsWith("<") || token === "<") {
      const value = decodeHtmlText(token);
      html.push(escapeHtml(value));
      text += value;
      continue;
    }

    const match = token.match(/^<\s*(\/?)\s*([a-z]+)([^>]*)>$/i);
    if (!match) continue;
    const closing = Boolean(match[1]);
    const sourceTag = match[2].toLowerCase();
    const attributes = match[3];
    const tag = sourceTag === "b" ? "strong" : sourceTag === "i" ? "em" : sourceTag === "p" ? "div" : sourceTag;

    if (closing) {
      if (tag === "br") continue;
      const index = tags.lastIndexOf(tag);
      if (index < 0) continue;
      while (tags.length > index) closeTopTag();
      continue;
    }

    if (tag === "br") {
      html.push("<br>");
      text += "\n";
      continue;
    }
    if (["strong", "em", "li"].includes(tag)) {
      if (tag === "li") {
        addLineBreak();
        const align = attributes.match(/\bdata-align\s*=\s*["'](left|center|right)["']/i)?.[1]?.toLowerCase();
        html.push(align ? `<li data-align="${align}">` : "<li>");
      } else {
        html.push(`<${tag}>`);
      }
      tags.push(tag);
      continue;
    }
    if (tag === "div") {
      if (text) addLineBreak();
      const align = attributes.match(/\bdata-align\s*=\s*["'](left|center|right)["']/i)?.[1]?.toLowerCase() || "left";
      html.push(`<div data-align="${align}">`);
      tags.push(tag);
      continue;
    }
    if (tag === "ul") {
      const bullet = attributes.match(/\bdata-bullet\s*=\s*["'](bullet|arrow|check)["']/i)?.[1]?.toLowerCase() || "bullet";
      html.push(`<ul data-bullet="${bullet}">`);
      tags.push(tag);
    }
  }

  while (tags.length) closeTopTag();
  return { html: html.join(""), text: text.replace(/\n+$/g, "") };
}

function parseNote(payload) {
  if (!isRecord(payload)) return { error: "Submit a valid list." };
  if (payload.title !== undefined && typeof payload.title !== "string") return { error: "Title must be text." };
  if (typeof payload.body !== "string") return { error: "List text is required." };
  if (payload.bodyHtml !== undefined && typeof payload.bodyHtml !== "string") return { error: "Formatted list text must be text." };
  if (payload.style !== undefined && typeof payload.style !== "string") return { error: "Choose a valid note style." };
  if (payload.tool !== undefined && typeof payload.tool !== "string") return { error: "Choose a valid writing utensil." };
  for (const field of ["titleFontSize", "bodyFontSize"]) {
    if (payload[field] !== undefined && (typeof payload[field] !== "number" || !Number.isFinite(payload[field]) || payload[field] < 6 || payload[field] > 48)) {
      return { error: "Text size must be between 6 and 48 pixels." };
    }
  }

  const title = (payload.title || "").trim();
  let body = payload.body.trim();
  let bodyHtml = "";
  if (typeof payload.bodyHtml === "string") {
    if (payload.bodyHtml.length > 48000) return { error: "Formatted list text is too long." };
    const sanitized = sanitizeRichBody(payload.bodyHtml);
    bodyHtml = sanitized.html;
    body = sanitized.text.trim();
  }
  const style = payload.style || "notepad";
  const tool = payload.tool || "pen";
  if (title.includes("\u0000") || body.includes("\u0000")) return { error: "Text cannot contain null characters." };
  if (title.length > 80) return { error: "Titles must be 80 characters or fewer." };
  if (!body) return { error: "List text is required." };
  if (body.length > 3000) return { error: "Lists must be 3,000 characters or fewer." };
  if (countWords(body) > 150) return { error: "Lists can contain up to 150 words." };
  if (!allowedStyles.has(style)) return { error: "Choose a valid note style." };
  if (!allowedTools.has(tool)) return { error: "Choose a valid writing utensil." };
  return {
    value: {
      title,
      body,
      bodyHtml,
      style,
      tool,
      titleFontSize: payload.titleFontSize ?? null,
      bodyFontSize: payload.bodyFontSize ?? null
    }
  };
}

app.get("/api/notes", async (req, res, next) => {
  try {
    const result = await getPool().query(
      `SELECT id, title, body, body_html AS "bodyHtml", style, tool,
              title_font_size AS "titleFontSize", body_font_size AS "bodyFontSize",
              created_at AS "createdAt"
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
    const { title, body, bodyHtml, style, tool, titleFontSize, bodyFontSize } = parsed.value;
    const result = await getPool().query(
      `INSERT INTO notes (id, title, body, body_html, style, tool, title_font_size, body_font_size)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, title, body, body_html AS "bodyHtml", style, tool,
                 title_font_size AS "titleFontSize", body_font_size AS "bodyFontSize",
                 created_at AS "createdAt"`,
      [randomUUID(), title, body, bodyHtml, style, tool, titleFontSize, bodyFontSize]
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
      body_html TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    ALTER TABLE notes ADD COLUMN IF NOT EXISTS body_html TEXT NOT NULL DEFAULT '';
    ALTER TABLE notes ADD COLUMN IF NOT EXISTS title_font_size REAL;
    ALTER TABLE notes ADD COLUMN IF NOT EXISTS body_font_size REAL;
    CREATE INDEX IF NOT EXISTS notes_created_at_idx ON notes (created_at DESC);
  `);
}

module.exports = app;

if (require.main === module) {
  app.listen(port, () => console.log(`Server listening on port ${port}`));
}
