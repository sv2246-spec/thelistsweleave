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

try {
  const notes = JSON.parse(localStorage.getItem(storageKey) || "[]");
  if (Array.isArray(notes) && notes.length) {
    communitySection.hidden = false;
    for (const note of notes) {
      const paper = papers[note.style] || papers.notepad;
      const card = document.createElement("article");
      card.className = "archive-note";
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
    }
  }
} catch {
  // Keep the existing archive visible if local browser data is unavailable.
}
