"use strict";

const paperStyles = [
  { id: "sticky-note", label: "Post-it", file: "sticky%20note.png", alt: "Yellow Post-it note" },
  { id: "notepad", label: "Notepad", file: "notepad.png", alt: "Lined notepad paper" },
  { id: "crumpled-page", label: "Crumpled", file: "crumpled%20page.webp", alt: "Crumpled lined page" },
  { id: "notebook-page", label: "Page", file: "notebook%20page.png", alt: "Torn notebook page" },
  { id: "paper-napkin", label: "Napkin", file: "paper%20napkin.png", alt: "Napkin" }
];

const writingTools = [
  { id: "pencil", label: "Pencil", file: "pencil.png", alt: "Yellow pencil" },
  { id: "pen", label: "Pen", file: "pen.png", alt: "Blue pen" },
  { id: "marker", label: "Marker", file: "marker.png", alt: "Red marker" }
];

const bulletStyles = [
  { id: "bullet", symbol: "•", label: "bullet point" },
  { id: "arrow", symbol: "→", label: "arrow" },
  { id: "check", symbol: "✓", label: "check mark" }
];
const alignments = ["left", "center", "right"];
const preview = document.querySelector("#note-preview");
const paperImage = preview.querySelector(".note-paper");
const toolImage = document.querySelector(".note-tool");
const styleButton = document.querySelector("#choose-style");
const colorButton = document.querySelector("#choose-color");
const boldButton = document.querySelector("#bold-text");
const italicButton = document.querySelector("#italic-text");
const bulletButton = document.querySelector("#bullet-style");
const bulletIcon = document.querySelector("#bullet-icon");
const alignmentButton = document.querySelector("#align-text");
const alignmentIcon = document.querySelector("#alignment-icon");
const submitButton = document.querySelector("#submit-list");
const titleInput = document.querySelector("#list-title");
const bodyInput = document.querySelector("#list-body");
const counter = document.querySelector("#word-count");
const status = document.querySelector("#editor-status");
const measureCanvas = document.createElement("canvas");
const measureContext = measureCanvas.getContext("2d");
let styleIndex = 1;
let toolIndex = 1;
let bulletIndex = 0;
let fitFrame = 0;
let savedSelection = null;
const activeInlineFormats = { strong: false, em: false };

function editorText() {
  return (bodyInput.innerText || bodyInput.textContent || "").replace(/\r/g, "").replace(/\u00a0/g, " ").trim();
}

function queueTextFit() {
  cancelAnimationFrame(fitFrame);
  fitFrame = requestAnimationFrame(fitTextToNote);
}

function fitTextToNote() {
  for (const field of [titleInput, bodyInput]) {
    field.style.fontSize = "";
    if (field === bodyInput && !editorText()) continue;

    const baseSize = parseFloat(getComputedStyle(field).fontSize);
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
  const count = wordCount(editorText());
  counter.textContent = `${count} / 150 words`;
  counter.setAttribute("aria-label", `${count} of 150 words used`);
  bodyInput.dataset.empty = editorText() ? "false" : "true";
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function serializeEditorNode(node) {
  if (node.nodeType === Node.TEXT_NODE) return escapeHtml(node.nodeValue || "");
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const children = [...node.childNodes].map(serializeEditorNode).join("");
  const tag = node.tagName.toLowerCase();
  if (tag === "br") return "<br>";
  if (tag === "strong" || tag === "b") return `<strong>${children}</strong>`;
  if (tag === "em" || tag === "i") return `<em>${children}</em>`;
  if (tag === "ul") {
    const bullet = bulletStyles.some((style) => style.id === node.dataset.bullet) ? node.dataset.bullet : "bullet";
    return `<ul data-bullet="${bullet}">${children}</ul>`;
  }
  if (tag === "li") {
    const align = alignments.includes(node.dataset.align) ? ` data-align="${node.dataset.align}"` : "";
    return `<li${align}>${children}</li>`;
  }
  if (tag === "div" || tag === "p") {
    const align = alignments.includes(node.dataset.align) ? node.dataset.align : "left";
    return `<div data-align="${align}">${children}</div>`;
  }
  return children;
}

function serializeEditor() {
  const content = [...bodyInput.childNodes].map(serializeEditorNode).join("");
  const align = alignments.includes(bodyInput.dataset.align) ? bodyInput.dataset.align : "";
  return align ? `<div data-align="${align}">${content}</div>` : content;
}

function selectionIsInEditor(range) {
  return range && (range.commonAncestorContainer === bodyInput || bodyInput.contains(range.commonAncestorContainer));
}

document.addEventListener("selectionchange", () => {
  const selection = window.getSelection();
  if (selection?.rangeCount && selectionIsInEditor(selection.getRangeAt(0))) {
    savedSelection = selection.getRangeAt(0).cloneRange();
    bulletButton.setAttribute("aria-pressed", String(selectedLists(selection.getRangeAt(0)).length > 0));
    boldButton.setAttribute("aria-pressed", String(activeInlineFormats.strong));
    italicButton.setAttribute("aria-pressed", String(activeInlineFormats.em));
  }
});

function restoreEditorSelection() {
  bodyInput.focus({ preventScroll: true });
  const selection = window.getSelection();
  if (savedSelection && selectionIsInEditor(savedSelection)) {
    selection.removeAllRanges();
    selection.addRange(savedSelection);
  }
  if (!selection?.rangeCount || !selectionIsInEditor(selection.getRangeAt(0))) return null;
  return selection.getRangeAt(0);
}

function requireTextSelection() {
  const range = restoreEditorSelection();
  if (!range || range.collapsed) {
    status.textContent = "Select text in your list before applying formatting.";
    bodyInput.focus();
    return null;
  }
  return range;
}

function toggleInlineFormat(tag) {
  const range = requireTextSelection();
  if (!range || range.collapsed) return null;

  const matchingAncestor = (node) => {
    let element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    while (element && element !== bodyInput) {
      if (element.tagName.toLowerCase() === tag) return element;
      element = element.parentElement;
    }
    return null;
  };

  const unwrapMatching = (root) => {
    for (const element of [...root.querySelectorAll(tag)]) {
      const parent = element.parentNode;
      while (element.firstChild) parent.insertBefore(element.firstChild, element);
      element.remove();
    }
  };

  const selectedTextNodes = [];
  const walker = document.createTreeWalker(bodyInput, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const textNode = walker.currentNode;
    if (textNode.nodeValue && range.intersectsNode(textNode)) selectedTextNodes.push(textNode);
  }
  const removeFormat = selectedTextNodes.length > 0 && selectedTextNodes.every((node) => matchingAncestor(node));
  const fragment = range.extractContents();
  let firstInserted;
  let lastInserted;
  if (removeFormat) {
    unwrapMatching(fragment);
    firstInserted = fragment.firstChild;
    lastInserted = fragment.lastChild;
    range.insertNode(fragment);
  } else {
    const wrapper = document.createElement(tag);
    wrapper.append(fragment);
    firstInserted = wrapper;
    lastInserted = wrapper;
    range.insertNode(wrapper);
  }

  const selection = window.getSelection();
  selection.removeAllRanges();
  const updatedRange = document.createRange();
  if (firstInserted && lastInserted) {
    updatedRange.setStartBefore(firstInserted);
    updatedRange.setEndAfter(lastInserted);
  }
  selection.addRange(updatedRange);
  savedSelection = updatedRange.cloneRange();
  return !removeFormat;
}

function selectedLists(range) {
  return [...bodyInput.querySelectorAll("ul")].filter((list) => range.intersectsNode(list));
}

function updateBulletButton() {
  const bullet = bulletStyles[bulletIndex];
  bulletIcon.textContent = bullet.symbol;
  bulletButton.setAttribute("aria-label", `Apply ${bullet.label} list`);
  bulletButton.title = `Next list marker: ${bullet.label}`;
}

function listMarkerForSelection(range) {
  if (!range) return null;
  const node = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
  const list = node?.closest("ul");
  return list && bodyInput.contains(list) ? list : null;
}

function selectedBlocks(range) {
  const blocks = [...bodyInput.querySelectorAll("div, p, li")].filter((block) => range.intersectsNode(block));
  if (blocks.length) return blocks.filter((block) => ![...block.querySelectorAll("div, p, li")].some((child) => range.intersectsNode(child)));
  const node = range.startContainer.nodeType === Node.ELEMENT_NODE ? range.startContainer : range.startContainer.parentElement;
  const block = node?.closest("div, p, li");
  return block && bodyInput.contains(block) ? [block] : [bodyInput];
}

function setAlignmentIndicator(alignment) {
  alignmentIcon.dataset.align = alignment;
  alignmentButton.setAttribute("aria-label", `Align selected lines ${alignment}`);
}

for (const button of [boldButton, italicButton, bulletButton, alignmentButton]) {
  button.addEventListener("mousedown", (event) => event.preventDefault());
}

boldButton.addEventListener("click", () => {
  const range = restoreEditorSelection();
  if (!range) return;
  if (range.collapsed) {
    activeInlineFormats.strong = !activeInlineFormats.strong;
    boldButton.setAttribute("aria-pressed", String(activeInlineFormats.strong));
    return;
  }
  document.execCommand("bold");
  const selection = window.getSelection();
  if (selection?.rangeCount && selectionIsInEditor(selection.getRangeAt(0))) {
    savedSelection = selection.getRangeAt(0).cloneRange();
  }
  activeInlineFormats.strong = document.queryCommandState("bold");
  boldButton.setAttribute("aria-pressed", String(activeInlineFormats.strong));
  queueTextFit();
});

italicButton.addEventListener("click", () => {
  const range = restoreEditorSelection();
  if (!range) return;
  if (range.collapsed) {
    activeInlineFormats.em = !activeInlineFormats.em;
    italicButton.setAttribute("aria-pressed", String(activeInlineFormats.em));
    return;
  }
  const isItalic = toggleInlineFormat("em");
  if (isItalic === null) return;
  activeInlineFormats.em = isItalic;
  italicButton.setAttribute("aria-pressed", String(isItalic));
  queueTextFit();
});

bodyInput.addEventListener("beforeinput", (event) => {
  if (event.inputType !== "insertText" || !event.data || (!activeInlineFormats.strong && !activeInlineFormats.em)) return;
  const range = restoreEditorSelection();
  if (!range || !range.collapsed) return;
  event.preventDefault();
  const text = document.createTextNode(event.data);
  let content = text;
  if (activeInlineFormats.em) {
    const italic = document.createElement("em");
    italic.append(content);
    content = italic;
  }
  if (activeInlineFormats.strong) {
    const bold = document.createElement("strong");
    bold.append(content);
    content = bold;
  }
  range.insertNode(content);
  range.setStartAfter(content);
  range.collapse(true);
  const selection = window.getSelection();
  selection.removeAllRanges();
  selection.addRange(range);
  savedSelection = range.cloneRange();
  updateEditorInput();
});

bulletButton.addEventListener("click", () => {
  const range = requireTextSelection();
  if (!range) return;
  const existingLists = selectedLists(range);
  if (existingLists.length) {
    const current = existingLists[0].dataset.bullet || "bullet";
    if (current === "check") {
      document.execCommand("insertUnorderedList");
      bulletButton.setAttribute("aria-pressed", "false");
      status.textContent = "List markers removed from the selected lines.";
    } else {
      bulletIndex = (bulletStyles.findIndex((style) => style.id === current) + 1) % bulletStyles.length;
      for (const list of existingLists) list.dataset.bullet = bulletStyles[bulletIndex].id;
      bulletButton.setAttribute("aria-pressed", "true");
      status.textContent = "List marker updated.";
    }
  } else {
    const style = bulletStyles[bulletIndex];
    document.execCommand("insertUnorderedList");
    const selection = window.getSelection();
    const rangeAfterFormat = selection?.rangeCount ? selection.getRangeAt(0) : null;
    const list = listMarkerForSelection(rangeAfterFormat) || (rangeAfterFormat && selectedLists(rangeAfterFormat)[0]);
    if (!list) {
      status.textContent = "Select one or more lines to add a list marker.";
      return;
    }
    list.dataset.bullet = style.id;
    bulletButton.setAttribute("aria-pressed", "true");
    bulletIndex = (bulletIndex + 1) % bulletStyles.length;
    status.textContent = "List marker applied.";
  }
  updateBulletButton();
  updateWordCount();
  queueTextFit();
});

alignmentButton.addEventListener("click", () => {
  const range = requireTextSelection();
  if (!range) return;
  const blocks = selectedBlocks(range);
  const current = blocks[0].dataset.align || "left";
  const currentIndex = alignments.indexOf(current);
  const nextAlignment = alignments[(currentIndex + 1) % alignments.length];
  for (const block of blocks) {
    if (block === bodyInput) bodyInput.dataset.align = nextAlignment;
    else block.dataset.align = nextAlignment;
  }
  setAlignmentIndicator(nextAlignment);
  status.textContent = `Selected lines aligned ${nextAlignment}.`;
  queueTextFit();
});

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

styleButton.addEventListener("click", () => {
  styleIndex = (styleIndex + 1) % paperStyles.length;
  updateStyle();
});

colorButton.addEventListener("click", () => {
  toolIndex = (toolIndex + 1) % writingTools.length;
  updateTool();
});

function updateEditorInput() {
  const text = editorText();
  updateWordCount();
  if (text.length > 3000) status.textContent = "Lists must be 3,000 characters or fewer.";
  else if (wordCount(text) > 150) status.textContent = "A list can contain up to 150 words.";
  queueTextFit();
}

bodyInput.addEventListener("input", updateEditorInput);
titleInput.addEventListener("input", queueTextFit);
paperImage.addEventListener("load", queueTextFit);
window.addEventListener("resize", queueTextFit);
if ("ResizeObserver" in window) new ResizeObserver(queueTextFit).observe(preview);
if (document.fonts?.ready) document.fonts.ready.then(queueTextFit);

submitButton.addEventListener("click", async () => {
  const body = editorText();
  if (!body) {
    status.textContent = "Add your list before leaving it.";
    bodyInput.focus();
    return;
  }
  if (body.length > 3000) {
    status.textContent = "Lists must be 3,000 characters or fewer.";
    bodyInput.focus();
    return;
  }
  if (wordCount(body) > 150) {
    status.textContent = "A list can contain up to 150 words.";
    bodyInput.focus();
    return;
  }

  const note = {
    title: titleInput.value.trim(),
    body,
    bodyHtml: serializeEditor(),
    style: paperStyles[styleIndex].id,
    tool: writingTools[toolIndex].id
  };

  submitButton.disabled = true;
  status.textContent = "Saving your list\u2026";
  try {
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(note)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Your list could not be saved.");

    titleInput.value = "";
    bodyInput.replaceChildren();
    bodyInput.removeAttribute("data-align");
    savedSelection = null;
    activeInlineFormats.strong = false;
    activeInlineFormats.em = false;
    updateWordCount();
    bulletIndex = 0;
    updateBulletButton();
    setAlignmentIndicator("left");
    boldButton.setAttribute("aria-pressed", "false");
    italicButton.setAttribute("aria-pressed", "false");
    queueTextFit();
    status.textContent = "Your list has been saved. Visit the Archive to see it.";
  } catch (error) {
    status.textContent = error.message || "Your list could not be saved. Please try again.";
  } finally {
    submitButton.disabled = false;
  }
});

function updateStyleAndToolLabels() {
  styleButton.childNodes[0].nodeValue = `CHOOSE STYLE \u00b7 ${paperStyles[styleIndex].label.toUpperCase()} `;
  colorButton.childNodes[0].nodeValue = `CHOOSE COLOR \u00b7 ${writingTools[toolIndex].label.toUpperCase()} `;
}

updateStyleAndToolLabels();
updateBulletButton();
updateWordCount();
queueTextFit();
