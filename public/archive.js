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
let fitFrame = 0;

function fitTextElement(element) {
  if (!element.textContent.trim()) return;
  if (!element.dataset.baseFontSize) {
    element.dataset.baseFontSize = String(parseFloat(getComputedStyle(element).fontSize));
  }

  const baseSize = Number(element.dataset.baseFontSize);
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
  fitTextElement(card.querySelector(".archive-note-copy p"));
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
  const body = document.createElement("p");
  body.textContent = typeof note.body === "string" ? note.body : "";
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
