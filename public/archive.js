"use strict";

const storageKey = "thelistsweleave.notes.v1";
const papers = {
  "sticky-note": { file: "sticky%20note.png", alt: "Sticky note" },
  notepad: { file: "notepad.png", alt: "Notepad" },
  "crumpled-page": { file: "crumpled%20page.webp", alt: "Crumpled page" },
  "notebook-page": { file: "notebook%20page.png", alt: "Notebook page" },
  "paper-napkin": { file: "paper%20napkin.png", alt: "Paper napkin" }
};

const communitySection = document.querySelector(".community-archive");
const container = document.querySelector("#community-notes");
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
document.querySelectorAll(".archive-note > img").forEach((image) => image.addEventListener("load", queueArchiveFit));

try {
  const notes = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(notes) && notes.length) {
    communitySection.hidden = false;
    for (const note of notes) {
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
      title.textContent = note.title || "";
      const body = document.createElement("p");
      body.textContent = note.body || "";
      copy.append(title, body);
      card.append(image, copy);
      container.append(card);
      image.addEventListener("load", queueArchiveFit);
    }
  }
} catch {
  // Keep the existing archive visible if local browser data is unavailable.
}

queueArchiveFit();
