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
const measureCanvas = document.createElement("canvas");
const measureContext = measureCanvas.getContext("2d");
const formattedTags = new Set(["strong", "b", "em", "i", "br", "div", "p", "ul", "li"]);
let fitFrame = 0;

function fitTextElement(element) {
  if (!element.textContent.trim()) return;
  element.style.fontSize = "";
  const baseSize = parseFloat(getComputedStyle(element).fontSize);
  const minSize = 9;
  const fits = (size) => {
    element.style.fontSize = `${size}px`;
    if (element.matches("h2")) {
      measureContext.font = getComputedStyle(element).font;
      return measureContext.measureText(element.textContent).width <= element.clientWidth;
    }
    return element.scrollHeight <= element.clientHeight + 1 && element.scrollWidth <= element.clientWidth + 1;
  };

  let size = baseSize;
  while (size > minSize && !fits(size)) size = Math.max(minSize, size - 0.5);
  fits(size);
}

function fitArchiveNote(card) {
  fitTextElement(card.querySelector(".archive-note-copy h2"));
  fitTextElement(card.querySelector(".archive-note-body"));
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
  const element = document.createElement(canonicalTag);
  if (canonicalTag === "div" || canonicalTag === "li") {
    const align = ["left", "center", "right"].includes(source.dataset.align) ? source.dataset.align : "left";
    element.dataset.align = align;
  }
  if (canonicalTag === "ul") {
    const bullet = ["bullet", "arrow", "check"].includes(source.dataset.bullet) ? source.dataset.bullet : "bullet";
    element.dataset.bullet = bullet;
  }
  target.append(element);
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

if ("ResizeObserver" in window) {
  new ResizeObserver(queueArchiveFit).observe(archiveMain);
}
window.addEventListener("resize", queueArchiveFit);
if (document.fonts?.ready) document.fonts.ready.then(queueArchiveFit);

function renderNote(note) {
  const styleId = Object.hasOwn(papers, note.style) ? note.style : "notepad";
  const paper = papers[styleId];
  const card = document.createElement("article");
  card.className = "archive-note";
  card.dataset.style = styleId;
  card.dataset.tool = ["pencil", "pen", "marker"].includes(note.tool) ? note.tool : "pen";

  const image = document.createElement("img");
  image.src = `/media/${paper.file}`;
  image.alt = paper.alt;

  const copy = document.createElement("div");
  copy.className = "archive-note-copy";
  const title = document.createElement("h2");
  title.textContent = typeof note.title === "string" ? note.title : "";
  const body = document.createElement("div");
  body.className = "archive-note-body";
  renderFormattedBody(body, note);
  copy.append(title, body);
  card.append(image, copy);

  container.append(card);
  image.addEventListener("load", queueArchiveFit);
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
      archiveStatus.textContent = "No lists have been left yet. Be the first to contribute.";
      return;
    }

    notes.forEach(renderNote);
    archiveStatus.hidden = true;
    queueArchiveFit();
  } catch {
    archiveStatus.textContent = "The archive could not be loaded. Please try again later.";
  }
}

loadNotes();
