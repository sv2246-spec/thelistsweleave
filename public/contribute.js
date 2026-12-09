"use strict";

const paperStyles = [
  { id: "sticky-note", label: "Sticky note", file: "sticky%20note.png", alt: "Yellow sticky note" },
  { id: "notepad", label: "Notepad", file: "notepad.png", alt: "Lined notepad paper" },
  { id: "crumpled-page", label: "Crumpled", file: "crumpled%20page.webp", alt: "Crumpled lined page" },
  { id: "notebook-page", label: "Page", file: "notebook%20page.png", alt: "Torn notebook page" },
  { id: "paper-napkin", label: "Paper napkin", file: "paper%20napkin.png", alt: "Paper napkin" }
];

const writingTools = [
  { id: "pencil", label: "Pencil", file: "pencil.png", alt: "Yellow pencil" },
  { id: "pen", label: "Pen", file: "pen.png", alt: "Blue pen" },
  { id: "marker", label: "Marker", file: "marker.png", alt: "Red marker" }
];

const storageKey = "thelistsweleave.notes.v1";
const preview = document.querySelector("#note-preview");
const paperImage = preview.querySelector(".note-paper");
const toolImage = document.querySelector(".note-tool");
const styleButton = document.querySelector("#choose-style");
const colorButton = document.querySelector("#choose-color");
const submitButton = document.querySelector("#submit-list");
const titleInput = document.querySelector("#list-title");
const bodyInput = document.querySelector("#list-body");
const counter = document.querySelector("#word-count");
const status = document.querySelector("#editor-status");
const measureCanvas = document.createElement("canvas");
const measureContext = measureCanvas.getContext("2d");
let styleIndex = 1;
let toolIndex = 1;
let fitFrame = 0;

function queueTextFit() {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitTextToNote);
}

function fitTextToNote() {
  for (const field of [titleInput, bodyInput]) {
    if (!field.dataset.baseFontSize) {
      field.dataset.baseFontSize = String(parseFloat(getComputedStyle(field).fontSize));
    }

    const baseSize = Number(field.dataset.baseFontSize);
    const minSize = 10;
    const fits = (size) => {
      field.style.fontSize = `${size}px`;
      if (field === titleInput) {
        measureContext.font = getComputedStyle(field).font;
        const text = field.value || field.placeholder;
        return measureContext.measureText(text).width <= field.clientWidth - 8;
      }
      return field.scrollHeight <= field.clientHeight + 1 && field.scrollWidth <= field.clientWidth + 1;
    };

    let size = baseSize;
    while (size > minSize && !fits(size)) size = Math.max(minSize, size - 0.5);
    fits(size);
  }
}

function wordCount(text) {
  return (text.match(/[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/gu) || []).length;
}

function updateWordCount() {
  const count = wordCount(bodyInput.value);
  counter.textContent = `${count} / 150 words`;
  counter.setAttribute("aria-label", `${count} of 150 words used`);
}

function updateStyle() {
  const style = paperStyles[styleIndex];
  preview.dataset.style = style.id;
  paperImage.src = `/media/${style.file}`;
  paperImage.alt = style.alt;
  styleButton.childNodes[0].nodeValue = `CHOOSE STYLE \u00b7 ${style.label.toUpperCase()} `;
  styleButton.setAttribute("aria-label", `Choose note style; current style is ${style.label}.`);
  status.textContent = `Note style: ${style.label}.`;
  queueTextFit();
}

function updateTool() {
  const tool = writingTools[toolIndex];
  preview.dataset.tool = tool.id;
  toolImage.src = `/media/${tool.file}`;
  toolImage.alt = `Selected ${tool.alt.toLowerCase()}`;
  colorButton.childNodes[0].nodeValue = `CHOOSE COLOR \u00b7 ${tool.label.toUpperCase()} `;
  colorButton.setAttribute("aria-label", `Choose writing utensil; current utensil is ${tool.label}.`);
  status.textContent = `Writing tool: ${tool.label}.`;
  queueTextFit();
}

function readSavedNotes() {
  try {
    const notes = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return Array.isArray(notes) ? notes : [];
  } catch {
    return [];
  }
}

styleButton.addEventListener("click", () => {
  styleIndex = (styleIndex + 1) % paperStyles.length;
  updateStyle();
});

colorButton.addEventListener("click", () => {
  toolIndex = (toolIndex + 1) % writingTools.length;
  updateTool();
});

bodyInput.addEventListener("input", () => {
  const words = [...bodyInput.value.matchAll(/[\p{L}\p{N}]+(?:['\u2019-][\p{L}\p{N}]+)*/gu)];
  if (words.length > 150) {
    bodyInput.value = bodyInput.value.slice(0, words[150].index).trimEnd();
    status.textContent = "A list can contain up to 150 words.";
  }
  updateWordCount();
  queueTextFit();
});

titleInput.addEventListener("input", queueTextFit);
paperImage.addEventListener("load", queueTextFit);
window.addEventListener("resize", queueTextFit);
if ("ResizeObserver" in window) {
  new ResizeObserver(queueTextFit).observe(preview);
}
if (document.fonts?.ready) document.fonts.ready.then(queueTextFit);

submitButton.addEventListener("click", () => {
  const body = bodyInput.value.trim();
  if (!body) {
    status.textContent = "Add your list before leaving it.";
    bodyInput.focus();
    return;
  }
  if (wordCount(body) > 150) {
    status.textContent = "A list can contain up to 150 words.";
    bodyInput.focus();
    return;
  }

  const note = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title: titleInput.value.trim(),
    body,
    style: paperStyles[styleIndex].id,
    tool: writingTools[toolIndex].id,
    createdAt: new Date().toISOString()
  };

  try {
    const notes = readSavedNotes();
    notes.unshift(note);
    localStorage.setItem(storageKey, JSON.stringify(notes));
    titleInput.value = "";
    bodyInput.value = "";
    updateWordCount();
    queueTextFit();
    status.textContent = "Your list is saved in this browser. Visit the Archive to see it.";
  } catch {
    status.textContent = "This browser could not save your list. Check its storage settings and try again.";
  }
});

updateWordCount();
queueTextFit();
