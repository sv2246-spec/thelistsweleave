"use strict";

const papers = {
  "sticky-note": { file: "sticky%20note.png", alt: "Post-it note" },
  notepad: { file: "notepad.png", alt: "Notepad" },
  "crumpled-page": { file: "crumpled%20page.webp", alt: "Crumpled page" },
  "notebook-page": { file: "notebook%20page.png", alt: "Notebook page" },
  "paper-napkin": { file: "paper%20napkin.png", alt: "Napkin" }
};

const container = document.querySelector("#community-notes");
const archiveStatus = document.querySelector("#archive-status");
const archiveMain = document.querySelector(".archive-main");
const viewToggle = document.querySelector("#archive-view-toggle");
const noteDialog = document.querySelector("#note-dialog");
const selectedNote = document.querySelector("#selected-note");
const closeNoteButton = document.querySelector("#close-note");
const measureCanvas = document.createElement("canvas");
const measureContext = measureCanvas.getContext("2d");
const formattedTags = new Set(["strong", "b", "em", "i", "br", "div", "p", "ul", "li"]);
let fitFrame = 0;
let layoutFrame = 0;
let archiveNotes = [];
let noteCards = [];

function fitTextElement(element, preferredBaseSize = null) {
  if (!element.textContent.trim()) return;
  element.style.fontSize = "";
  const cssBaseSize = parseFloat(getComputedStyle(element).fontSize);
  const baseSize = Number.isFinite(preferredBaseSize) && preferredBaseSize > 0 ? preferredBaseSize : cssBaseSize;
  const minSize = 9;
  const isTitle = element.matches("h2");
  const fits = (size) => {
    element.style.fontSize = `${size.toFixed(2)}px`;
    if (isTitle) {
      measureContext.font = getComputedStyle(element).font;
      return measureContext.measureText(element.textContent).width <= element.clientWidth;
    }
    return element.scrollHeight <= element.clientHeight + 1 && element.scrollWidth <= element.clientWidth + 1;
  };

  if (fits(baseSize)) return;
  let low = minSize;
  let high = baseSize;
  for (let attempt = 0; attempt < 7 && high - low > 0.1; attempt += 1) {
    const middle = (low + high) / 2;
    if (fits(middle)) low = middle;
    else high = middle;
  }
  fits(low);
}

function fitArchiveNote(card) {
  const title = card.querySelector(".archive-note-copy h2");
  const body = card.querySelector(".archive-note-body");
  const expanded = card.classList.contains("archive-note-expanded");
  fitTextElement(title, expanded ? Number(title.dataset.submittedFontSize) : null);
  fitTextElement(body, expanded ? Number(body.dataset.submittedFontSize) : null);

  if (expanded) {
    const copy = card.querySelector(".archive-note-copy");
    const isSmallScreen = window.matchMedia("(max-width: 760px)").matches;
    const overflows = copy.scrollHeight > copy.clientHeight + 1 || copy.scrollWidth > copy.clientWidth + 1;
    if (isSmallScreen && overflows) {
      copy.tabIndex = 0;
      copy.setAttribute("role", "region");
      copy.setAttribute("aria-label", "Scrollable note text");
    } else {
      copy.removeAttribute("tabindex");
      copy.removeAttribute("role");
      copy.removeAttribute("aria-label");
    }
  }
}

function appendFormattedContent(source, target) {
  if (source.nodeType === Node.TEXT_NODE) {
    target.append(document.createTextNode(source.nodeValue || ""));
    return;
  }
  if (source.nodeType !== Node.ELEMENT_NODE) return;

  const tag = source.tagName.toLowerCase();
  if (!formattedTags.has(tag)) {
    for (const child of source.childNodes) appendFormattedContent(child, target);
    return;
  }

  const canonicalTag = tag === "b" ? "strong" : tag === "i" ? "em" : tag === "p" ? "div" : tag;
  let parent = target;
  if (canonicalTag === "li" && target.tagName !== "UL" && target.tagName !== "OL") {
    parent = document.createElement("ul");
    target.append(parent);
  }
  const element = document.createElement(canonicalTag);
  if (canonicalTag === "div" || canonicalTag === "li") {
    const align = ["left", "center", "right"].includes(source.dataset.align) ? source.dataset.align : "left";
    element.dataset.align = align;
  }
  if (canonicalTag === "ul") {
    const bullet = ["bullet", "arrow", "check"].includes(source.dataset.bullet) ? source.dataset.bullet : "bullet";
    element.dataset.bullet = bullet;
  }
  parent.append(element);
  for (const child of source.childNodes) appendFormattedContent(child, element);
}

function renderFormattedBody(body, note) {
  if (typeof note.bodyHtml !== "string" || !note.bodyHtml) {
    body.textContent = typeof note.body === "string" ? note.body : "";
    return;
  }
  const parsed = new DOMParser().parseFromString(note.bodyHtml, "text/html");
  for (const child of parsed.body.childNodes) appendFormattedContent(child, body);
}

function fitAllArchiveNotes() {
  document.querySelectorAll(".archive-note").forEach(fitArchiveNote);
}

function queueArchiveFit() {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitAllArchiveNotes);
}

function queuePileLayout() {
  cancelAnimationFrame(layoutFrame);
  layoutFrame = requestAnimationFrame(() => {
    layoutNotePile();
    fitAllArchiveNotes();
  });
}

if ("ResizeObserver" in window) {
  new ResizeObserver(queuePileLayout).observe(archiveMain);
}
window.addEventListener("resize", queuePileLayout);
if (document.fonts?.ready) document.fonts.ready.then(queueArchiveFit);

function seededValue(note, salt) {
  const source = `${note.id || note.title || note.body || "note"}:${salt}`;
  let hash = 2166136261;
  for (let index = 0; index < source.length; index += 1) {
    hash = Math.imul(hash ^ source.charCodeAt(index), 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function layoutNotePile() {
  if (!noteCards.length) return;
  const width = container.clientWidth;
  if (!width) return;

  const count = noteCards.length;
  const countScale = Math.min(1, Math.sqrt(25 / count));
  const baseWidth = 1.1 * Math.max(48, Math.min(116, width * 0.115 * countScale));
  const radiusX = Math.min(Math.max(0, (width - baseWidth * 1.4) / 2), baseWidth * Math.sqrt(count) * 0.45);
  const radiusY = baseWidth * Math.sqrt(count) * 0.3;
  const height = Math.ceil(radiusY * 2 + baseWidth * 1.4 + 40);
  const centerX = width / 2;
  const centerY = height / 2;
  container.style.height = `${height}px`;

  noteCards.forEach((card, index) => {
    const note = archiveNotes[index];
    const styleId = card.dataset.style;
    const aspect = styleId === "paper-napkin" ? 3 / 2 : ["notepad", "notebook-page"].includes(styleId) ? 750 / 840 : 1;
    const scale = 0.82 + seededValue(note, "size") * 0.36;
    const cardWidth = baseWidth * scale;
    const cardHeight = cardWidth / aspect;
    const radial = count <= 1 ? 0 : Math.sqrt((index + 0.5) / count);
    const angle = index * 2.399963229728653 + (seededValue(note, "angle") - 0.5) * 0.42;
    const xJitter = (seededValue(note, "x") - 0.5) * cardWidth * 0.3;
    const yJitter = (seededValue(note, "y") - 0.5) * cardHeight * 0.25;
    const x = Math.min(width - cardWidth / 2, Math.max(cardWidth / 2, centerX + Math.cos(angle) * radial * radiusX + xJitter));
    const y = Math.min(height - cardHeight / 2, Math.max(cardHeight / 2, centerY + Math.sin(angle) * radial * radiusY + yJitter));

    card.style.setProperty("--pile-x", `${x}px`);
    card.style.setProperty("--pile-y", `${y}px`);
    card.style.setProperty("--card-width", `${cardWidth}px`);
    card.style.setProperty("--note-tilt", `${(seededValue(note, "tilt") - 0.5) * 16}deg`);
    card.style.setProperty("--pile-layer", String(count - index));
  });
}

function openNote(sourceCard) {
  const expanded = sourceCard.cloneNode(true);
  expanded.removeAttribute("role");
  expanded.removeAttribute("tabindex");
  expanded.removeAttribute("aria-label");
  expanded.removeAttribute("style");
  expanded.classList.add("archive-note-expanded");
  selectedNote.replaceChildren(expanded);
  noteDialog.showModal();
  closeNoteButton.focus();
  requestAnimationFrame(() => fitArchiveNote(expanded));
}

closeNoteButton.addEventListener("click", () => noteDialog.close());
noteDialog.addEventListener("click", (event) => {
  if (event.target === noteDialog) noteDialog.close();
});
noteDialog.addEventListener("close", () => selectedNote.replaceChildren());

viewToggle.addEventListener("click", () => {
  const isGrid = container.classList.toggle("is-grid");
  viewToggle.setAttribute("aria-pressed", String(isGrid));
  viewToggle.textContent = isGrid ? "PILE VIEW" : "EXPLODE VIEW";
  noteCards.forEach((card) => { card.style.zIndex = ""; });
  queuePileLayout();
});

function renderNote(note, index, total) {
  const styleId = Object.hasOwn(papers, note.style) ? note.style : "notepad";
  const paper = papers[styleId];
  const card = document.createElement("article");
  card.className = "archive-note";
  card.dataset.style = styleId;
  card.dataset.tool = ["pencil", "pen", "marker"].includes(note.tool) ? note.tool : "pen";
  card.setAttribute("role", "button");
  card.tabIndex = 0;
  card.addEventListener("click", () => openNote(card));
  card.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openNote(card);
    }
  });
  const updateLayer = (active) => {
    card.style.zIndex = active ? String(container.classList.contains("is-grid") ? 2 : total + 1) : "";
  };
  card.addEventListener("pointerenter", () => updateLayer(true));
  card.addEventListener("pointerleave", () => updateLayer(false));
  card.addEventListener("focus", () => updateLayer(true));
  card.addEventListener("blur", () => updateLayer(false));

  const image = document.createElement("img");
  image.src = `/media/${paper.file}`;
  image.alt = paper.alt;
  image.decoding = "async";

  const copy = document.createElement("div");
  copy.className = "archive-note-copy";
  const title = document.createElement("h2");
  title.textContent = typeof note.title === "string" ? note.title : "";
  if (typeof note.titleFontSize === "number" && Number.isFinite(note.titleFontSize) && note.titleFontSize > 0) {
    title.dataset.submittedFontSize = String(note.titleFontSize);
  }
  const body = document.createElement("div");
  body.className = "archive-note-body";
  if (typeof note.bodyFontSize === "number" && Number.isFinite(note.bodyFontSize) && note.bodyFontSize > 0) {
    body.dataset.submittedFontSize = String(note.bodyFontSize);
  }
  renderFormattedBody(body, note);
  copy.append(title, body);
  card.append(image, copy);

  container.append(card);
  noteCards.push(card);
}

async function loadNotes() {
  try {
    const response = await fetch("/api/notes", { headers: { Accept: "application/json" } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Could not load lists.");
    const notes = Array.isArray(result) ? result : result.notes;
    if (!Array.isArray(notes)) throw new Error("The archive response was not valid.");

    container.replaceChildren();
    if (!notes.length) {
      container.style.height = "";
      viewToggle.disabled = true;
      archiveStatus.textContent = "No lists have been left yet. Be the first to contribute.";
      return;
    }

    viewToggle.disabled = false;
    archiveNotes = notes;
    noteCards = [];
    notes.forEach((note, index) => renderNote(note, index, notes.length));
    if (window.matchMedia("(pointer: coarse)").matches) {
      container.classList.add("is-grid");
      viewToggle.hidden = true;
    }
    archiveStatus.hidden = true;
    queuePileLayout();
  } catch {
    archiveStatus.textContent = "The archive could not be loaded. Please try again later.";
  }
}

loadNotes();
