"use strict";

const papers = {
  "sticky-note": { file: "sticky%20note.png", alt: "Post-it note" },
  notepad: { file: "notepad.png", alt: "Notepad" },
  "crumpled-page": { file: "crumpled%20page.webp", alt: "Crumpled page" },
  "notebook-page": { file: "notebook%20page.png", alt: "Notebook page" },
  "paper-napkin": { file: "paper%20napkin.png", alt: "Napkin" }
};
const reasons = {
  spam: "Spam or advertising",
  harmful: "Harmful content",
  "personal-information": "Personal information",
  other: "Other concern"
};
const tools = new Set(["pencil", "pen", "marker"]);

const status = document.querySelector("#moderation-status");
const loginForm = document.querySelector("#moderation-login");
const passwordInput = document.querySelector("#moderation-password");
const logoutButton = document.querySelector("#moderation-logout");
const queue = document.querySelector("#moderation-queue");
const items = document.querySelector("#moderation-items");

async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "The moderation request failed.");
    error.status = response.status;
    throw error;
  }
  return result;
}

function addText(parent, tagName, text, className) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function renderItem(item) {
  const note = item.note;
  const style = Object.hasOwn(papers, note.style) ? note.style : "notepad";
  const card = document.createElement("article");
  card.className = "moderation-card";
  card.dataset.hidden = String(Boolean(note.isHidden));
  card.dataset.tool = tools.has(note.tool) ? note.tool : "pen";

  const image = document.createElement("img");
  image.src = `/media/${papers[style].file}`;
  image.alt = papers[style].alt;
  card.append(image);
  const copy = document.createElement("div");
  copy.className = "moderation-note-copy";
  addText(copy, "h2", note.title || "Untitled list");
  addText(copy, "p", note.body || "");
  card.append(copy);

  const reportList = document.createElement("ul");
  reportList.className = "moderation-reports";
  for (const report of item.reports || []) {
    const entry = document.createElement("li");
    const reason = reasons[report.reason] || "Other concern";
    addText(entry, "strong", `${reason} · ${report.status}`);
    if (report.details) addText(entry, "p", report.details);
    reportList.append(entry);
  }
  card.append(reportList);

  const actions = document.createElement("div");
  actions.className = "moderation-actions";
  const visibilityButton = document.createElement("button");
  visibilityButton.className = "outline-button";
  visibilityButton.type = "button";
  visibilityButton.textContent = note.isHidden ? "RESTORE LIST" : "HIDE LIST";
  visibilityButton.addEventListener("click", () => runAction(note.id, note.isHidden ? "restore" : "hide"));
  actions.append(visibilityButton);

  if ((item.reports || []).some((report) => report.status === "pending")) {
    const dismissButton = document.createElement("button");
    dismissButton.className = "outline-button";
    dismissButton.type = "button";
    dismissButton.textContent = "DISMISS REPORTS";
    dismissButton.addEventListener("click", () => runAction(note.id, "dismiss-reports"));
    actions.append(dismissButton);
  }
  card.append(actions);
  items.append(card);
}

function showLogin(message) {
  queue.hidden = true;
  logoutButton.hidden = true;
  loginForm.hidden = false;
  status.textContent = message;
}

async function loadQueue() {
  try {
    const result = await api("/api/moderation/reports");
    const records = Array.isArray(result.items) ? result.items : [];
    items.replaceChildren();
    records.forEach(renderItem);
    loginForm.hidden = true;
    logoutButton.hidden = false;
    queue.hidden = false;
    status.textContent = records.length ? `${records.length} list${records.length === 1 ? "" : "s"} in the moderation queue.` : "No lists are waiting for review.";
  } catch (error) {
    if (error.status === 401) {
      showLogin("Sign in to review reported lists.");
      return;
    }
    status.textContent = "The moderation queue could not be loaded. Please try again.";
  }
}

async function runAction(noteId, action) {
  status.textContent = "Saving moderation action…";
  try {
    await api(`/api/moderation/notes/${encodeURIComponent(noteId)}/${action}`, { method: "POST", body: "{}" });
    await loadQueue();
  } catch (error) {
    status.textContent = error.status === 401 ? "Your moderator session expired. Please sign in again." : error.message;
    if (error.status === 401) showLogin(status.textContent);
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  status.textContent = "Signing in…";
  const button = loginForm.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    await api("/api/moderation/login", { method: "POST", body: JSON.stringify({ password: passwordInput.value }) });
    passwordInput.value = "";
    await loadQueue();
  } catch (error) {
    showLogin(error.message || "Sign in failed.");
  } finally {
    button.disabled = false;
  }
});

logoutButton.addEventListener("click", async () => {
  try {
    await api("/api/moderation/logout", { method: "POST", body: "{}" });
    showLogin("You have signed out.");
  } catch {
    status.textContent = "You could not be signed out. Please try again.";
  }
});

loadQueue();
