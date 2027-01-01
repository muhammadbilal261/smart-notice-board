import {
  BOARD_WIDTH,
  BOARD_HEIGHT,
  MAX_TEXT_LENGTH,
  SCROLL_STEP_MS,
  BLINK_INTERVAL_MS,
  DEFAULT_DISPLAY_OPTIONS,
  sanitizeText,
  normalizeDisplayOptions,
  getDisplayMetrics,
  formatLine,
  formatModeLine,
} from "./protocol.js?v=4";
import { BleManager, shortUuid } from "./bluetooth.js?v=4";

// Standard 5x7 ASCII font (column-major, 5 bytes/char, bit 0 = top, bit 6 = bottom).
// Lowercase a-z automatically maps to uppercase A-Z.
const FONT_5X7 = {
  " ": [0x00, 0x00, 0x00, 0x00, 0x00],
  "!": [0x00, 0x00, 0x5f, 0x00, 0x00],
  '"': [0x00, 0x07, 0x00, 0x07, 0x00],
  "#": [0x14, 0x7f, 0x14, 0x7f, 0x14],
  "$": [0x24, 0x2a, 0x7f, 0x2a, 0x12],
  "%": [0x23, 0x13, 0x08, 0x64, 0x62],
  "&": [0x36, 0x49, 0x55, 0x22, 0x50],
  "'": [0x00, 0x05, 0x03, 0x00, 0x00],
  "(": [0x00, 0x1c, 0x22, 0x41, 0x00],
  ")": [0x00, 0x41, 0x22, 0x1c, 0x00],
  "*": [0x14, 0x08, 0x3e, 0x08, 0x14],
  "+": [0x08, 0x08, 0x3e, 0x08, 0x08],
  ",": [0x00, 0x50, 0x30, 0x00, 0x00],
  "-": [0x08, 0x08, 0x08, 0x08, 0x08],
  ".": [0x00, 0x60, 0x60, 0x00, 0x00],
  "/": [0x20, 0x10, 0x08, 0x04, 0x02],
  "0": [0x3e, 0x51, 0x49, 0x45, 0x3e],
  "1": [0x00, 0x42, 0x7f, 0x40, 0x00],
  "2": [0x42, 0x61, 0x51, 0x49, 0x46],
  "3": [0x21, 0x41, 0x45, 0x4b, 0x31],
  "4": [0x18, 0x14, 0x12, 0x7f, 0x10],
  "5": [0x27, 0x45, 0x45, 0x45, 0x39],
  "6": [0x3c, 0x4a, 0x49, 0x49, 0x30],
  "7": [0x01, 0x71, 0x09, 0x05, 0x03],
  "8": [0x36, 0x49, 0x49, 0x49, 0x36],
  "9": [0x06, 0x49, 0x49, 0x29, 0x1e],
  ":": [0x00, 0x36, 0x36, 0x00, 0x00],
  ";": [0x00, 0x56, 0x36, 0x00, 0x00],
  "<": [0x08, 0x14, 0x22, 0x41, 0x00],
  "=": [0x14, 0x14, 0x14, 0x14, 0x14],
  ">": [0x00, 0x41, 0x22, 0x14, 0x08],
  "?": [0x02, 0x01, 0x51, 0x09, 0x06],
  "@": [0x32, 0x49, 0x79, 0x41, 0x3e],
  "A": [0x7e, 0x11, 0x11, 0x11, 0x7e],
  "B": [0x7f, 0x49, 0x49, 0x49, 0x36],
  "C": [0x3e, 0x41, 0x41, 0x41, 0x22],
  "D": [0x7f, 0x41, 0x41, 0x22, 0x1c],
  "E": [0x7f, 0x49, 0x49, 0x49, 0x41],
  "F": [0x7f, 0x09, 0x09, 0x09, 0x01],
  "G": [0x3e, 0x41, 0x49, 0x49, 0x7a],
  "H": [0x7f, 0x08, 0x08, 0x08, 0x7f],
  "I": [0x00, 0x41, 0x7f, 0x41, 0x00],
  "J": [0x20, 0x40, 0x41, 0x3f, 0x01],
  "K": [0x7f, 0x08, 0x14, 0x22, 0x41],
  "L": [0x7f, 0x40, 0x40, 0x40, 0x40],
  "M": [0x7f, 0x02, 0x0c, 0x02, 0x7f],
  "N": [0x7f, 0x04, 0x08, 0x10, 0x7f],
  "O": [0x3e, 0x41, 0x41, 0x41, 0x3e],
  "P": [0x7f, 0x09, 0x09, 0x09, 0x06],
  "Q": [0x3e, 0x41, 0x51, 0x21, 0x5e],
  "R": [0x7f, 0x09, 0x19, 0x29, 0x46],
  "S": [0x46, 0x49, 0x49, 0x49, 0x31],
  "T": [0x01, 0x01, 0x7f, 0x01, 0x01],
  "U": [0x3f, 0x40, 0x40, 0x40, 0x3f],
  "V": [0x1f, 0x20, 0x40, 0x20, 0x1f],
  "W": [0x3f, 0x40, 0x38, 0x40, 0x3f],
  "X": [0x63, 0x14, 0x08, 0x14, 0x63],
  "Y": [0x07, 0x08, 0x70, 0x08, 0x07],
  "Z": [0x61, 0x51, 0x49, 0x45, 0x43],
  "[": [0x00, 0x7f, 0x41, 0x41, 0x00],
  "\\": [0x02, 0x04, 0x08, 0x10, 0x20],
  "]": [0x00, 0x41, 0x41, 0x7f, 0x00],
  "^": [0x04, 0x02, 0x01, 0x02, 0x04],
  "_": [0x40, 0x40, 0x40, 0x40, 0x40],
  "`": [0x00, 0x01, 0x02, 0x04, 0x00],
  "{": [0x00, 0x08, 0x36, 0x41, 0x00],
  "|": [0x00, 0x00, 0x7f, 0x00, 0x00],
  "}": [0x00, 0x41, 0x36, 0x08, 0x00],
  "~": [0x08, 0x04, 0x08, 0x10, 0x08],
};

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function createBoxId() {
  return `box_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

class LedMatrix {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.cell = 8;
    this.radius = 2.9;

    this.canvas.width = BOARD_WIDTH * this.cell;
    this.canvas.height = BOARD_HEIGHT * this.cell;

    this.buffer = new Uint8Array(BOARD_WIDTH * BOARD_HEIGHT);
    this.text = "";
    this.options = { ...DEFAULT_DISPLAY_OPTIONS };
    this.metrics = getDisplayMetrics("", this.options);
    this.rafId = null;
    this.animStartMs = 0;

    this.renderBuffer();
  }

  clearBuffer() {
    this.buffer.fill(0);
  }

  setPixel(x, y) {
    if (x < 0 || x >= BOARD_WIDTH || y < 0 || y >= BOARD_HEIGHT) return;
    this.buffer[y * BOARD_WIDTH + x] = 1;
  }

  drawTextToBuffer(text, startX, startY, scale) {
    let cursorX = Math.floor(startX);
    for (let i = 0; i < text.length; i++) {
      const ch = text[i].toUpperCase();
      const cols = FONT_5X7[ch] || FONT_5X7[" "];

      for (let col = 0; col < 5; col++) {
        const bits = cols[col];
        for (let row = 0; row < 7; row++) {
          if ((bits >> row) & 1) {
            for (let sy = 0; sy < scale; sy++) {
              for (let sx = 0; sx < scale; sx++) {
                this.setPixel(
                  cursorX + col * scale + sx,
                  startY + row * scale + sy
                );
              }
            }
          }
        }
      }
      cursorX += 6 * scale;
    }
  }

  renderBuffer() {
    const ctx = this.ctx;
    const cell = this.cell;
    const half = cell / 2;
    const r = this.radius;

    ctx.fillStyle = "#080303";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // Off LEDs
    ctx.fillStyle = "#220808";
    ctx.beginPath();
    for (let y = 0; y < BOARD_HEIGHT; y++) {
      const cy = y * cell + half;
      const rowOffset = y * BOARD_WIDTH;
      for (let x = 0; x < BOARD_WIDTH; x++) {
        if (this.buffer[rowOffset + x] === 0) {
          const cx = x * cell + half;
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        }
      }
    }
    ctx.fill();

    // On LEDs (red glow)
    ctx.fillStyle = "#ff2b2b";
    ctx.shadowColor = "#ff2b2b";
    ctx.shadowBlur = 4;
    ctx.beginPath();
    for (let y = 0; y < BOARD_HEIGHT; y++) {
      const cy = y * cell + half;
      const rowOffset = y * BOARD_WIDTH;
      for (let x = 0; x < BOARD_WIDTH; x++) {
        if (this.buffer[rowOffset + x] === 1) {
          const cx = x * cell + half;
          ctx.moveTo(cx + r, cy);
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
        }
      }
    }
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  stopAnimation() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  showText(text, options = {}) {
    this.stopAnimation();
    this.text = text;
    this.options = normalizeDisplayOptions(options);
    this.metrics = getDisplayMetrics(text, this.options);
    this.clearBuffer();

    if (!text) {
      this.renderBuffer();
      return this.metrics;
    }

    const { mode, scale, textWidth, direction, blink } = this.metrics;
    const textHeight = 7 * scale;
    const startY = Math.floor((BOARD_HEIGHT - textHeight) / 2);

    // Steady text (with or without 1-second blink)
    if (mode === "scale1" || mode === "scale2") {
      const startX = Math.floor((BOARD_WIDTH - textWidth) / 2);
      this.drawTextToBuffer(text, startX, startY, scale);
      this.renderBuffer();

      if (!blink) {
        return this.metrics;
      }

      let lastVisible = true;
      this.animStartMs = performance.now();

      const blinkFrame = (now) => {
        const elapsed = now - this.animStartMs;
        const isVisible = Math.floor(elapsed / BLINK_INTERVAL_MS) % 2 === 0;
        if (isVisible !== lastVisible) {
          lastVisible = isVisible;
          this.clearBuffer();
          if (isVisible) {
            this.drawTextToBuffer(this.text, startX, startY, scale);
          }
          this.renderBuffer();
        }
        this.rafId = requestAnimationFrame(blinkFrame);
      };

      this.rafId = requestAnimationFrame(blinkFrame);
      return this.metrics;
    }

    // Scrolling text (direction R->L or L->R, optional 1-second blink)
    const totalSteps = BOARD_WIDTH + textWidth;
    this.animStartMs = performance.now();

    const scrollFrame = (now) => {
      const elapsed = now - this.animStartMs;
      const offset = Math.floor(elapsed / SCROLL_STEP_MS) % totalSteps;
      const startX =
        direction === "L"
          ? -textWidth + offset
          : BOARD_WIDTH - offset;
      const isVisible =
        !blink || Math.floor(elapsed / BLINK_INTERVAL_MS) % 2 === 0;

      this.clearBuffer();
      if (isVisible) {
        this.drawTextToBuffer(this.text, startX, startY, scale);
      }
      this.renderBuffer();
      this.rafId = requestAnimationFrame(scrollFrame);
    };

    this.rafId = requestAnimationFrame(scrollFrame);
    return this.metrics;
  }

  clear() {
    return this.showText("", this.options);
  }
}

// Storage Keys
const STORAGE_UUID_KEY = "snb_custom_service_uuid";
const STORAGE_BOXES_KEY = "snb_saved_boxes_v1";
const STORAGE_OPTIONS_KEY = "snb_display_options_v1";
const MAX_LOG_LINES = 80;

// DOM Elements
const els = {
  modeSubtitle: document.getElementById("modeSubtitle"),
  connectBtn: document.getElementById("connectBtn"),
  noticeBanner: document.getElementById("noticeBanner"),
  simState: document.getElementById("simState"),
  ledCanvas: document.getElementById("ledCanvas"),
  metaMode: document.getElementById("metaMode"),
  metaWidth: document.getElementById("metaWidth"),
  metaScrollTime: document.getElementById("metaScrollTime"),
  framePreview: document.getElementById("framePreview"),
  dirRtlBtn: document.getElementById("dirRtlBtn"),
  dirLtrBtn: document.getElementById("dirLtrBtn"),
  blinkToggle: document.getElementById("blinkToggle"),
  forceScrollToggle: document.getElementById("forceScrollToggle"),
  boxCount: document.getElementById("boxCount"),
  addBoxBtn: document.getElementById("addBoxBtn"),
  boxesList: document.getElementById("boxesList"),
  selectedSummary: document.getElementById("selectedSummary"),
  runBtn: document.getElementById("runBtn"),
  stopBtn: document.getElementById("stopBtn"),
  bleState: document.getElementById("bleState"),
  bleDeviceInfo: document.getElementById("bleDeviceInfo"),
  customServiceInput: document.getElementById("customServiceInput"),
  clearLogBtn: document.getElementById("clearLogBtn"),
  bleLog: document.getElementById("bleLog"),
};

// App State
function loadDisplayOptions() {
  try {
    const raw = localStorage.getItem(STORAGE_OPTIONS_KEY);
    if (!raw) return { ...DEFAULT_DISPLAY_OPTIONS };
    return normalizeDisplayOptions(JSON.parse(raw));
  } catch (_) {
    return { ...DEFAULT_DISPLAY_OPTIONS };
  }
}

function saveDisplayOptions() {
  try {
    localStorage.setItem(STORAGE_OPTIONS_KEY, JSON.stringify(displayOptions));
  } catch (_) {
    // ignore storage errors
  }
}

function loadSavedBoxesState() {
  try {
    const raw = localStorage.getItem(STORAGE_BOXES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.boxes) && parsed.boxes.length > 0) {
        const boxes = parsed.boxes.map((b) => ({
          id: typeof b?.id === "string" && b.id ? b.id : createBoxId(),
          text: typeof b?.text === "string" ? b.text : "",
        }));
        const hasSelected = boxes.some((b) => b.id === parsed.selectedId);
        return {
          boxes,
          selectedId: hasSelected ? parsed.selectedId : boxes[0].id,
        };
      }
    }
  } catch (_) {
    // ignore storage errors
  }

  const firstId = createBoxId();
  return {
    boxes: [{ id: firstId, text: "HELLO" }],
    selectedId: firstId,
  };
}

function saveBoxesState() {
  try {
    localStorage.setItem(
      STORAGE_BOXES_KEY,
      JSON.stringify({ boxes, selectedId })
    );
  } catch (_) {
    // ignore storage errors
  }
}

let displayOptions = loadDisplayOptions();
const initialBoxesState = loadSavedBoxesState();
let boxes = initialBoxesState.boxes;
let selectedId = initialBoxesState.selectedId;
let activeText = "";
let isCleared = false;

const boxRefs = new Map(); // id -> DOM refs for fast in-place updates
const sim = new LedMatrix(els.ledCanvas);

// Helpers
function getSelectedIndex() {
  const idx = boxes.findIndex((b) => b.id === selectedId);
  return idx >= 0 ? idx : 0;
}

function getSelectedBox() {
  return boxes[getSelectedIndex()];
}

function showBanner(message, type = "info") {
  els.noticeBanner.textContent = message;
  els.noticeBanner.className = "notice-banner";
  if (type === "ok") els.noticeBanner.classList.add("ok");
  if (type === "error") els.noticeBanner.classList.add("error");
}

function appendLog(message, type = "info") {
  const allowedTypes = new Set(["info", "ok", "warn", "error", "tx", "rx"]);
  const safeType = allowedTypes.has(type) ? type : "info";

  const now = new Date();
  const time = now.toTimeString().slice(0, 8);

  const line = document.createElement("div");
  line.className = `log-line log-${safeType}`;
  line.textContent = `[${time}] ${message}`;
  els.bleLog.appendChild(line);

  while (els.bleLog.children.length > MAX_LOG_LINES) {
    els.bleLog.removeChild(els.bleLog.firstChild);
  }
  els.bleLog.scrollTop = els.bleLog.scrollHeight;
}

function setSimPill(label, isRunning) {
  els.simState.textContent = label;
  els.simState.className = isRunning ? "pill pill-running" : "pill pill-idle";
}

function formatScrollTime(metrics) {
  if (metrics.mode === "empty") return "-";
  if (metrics.mode === "scroll") {
    return `${(metrics.minDurationMs / 1000).toFixed(2)} s`;
  }
  return "Steady";
}

function updateMetricsUI(metrics) {
  els.metaMode.textContent = metrics.label;
  els.metaWidth.textContent = `${metrics.textWidth} px`;
  els.metaScrollTime.textContent = formatScrollTime(metrics);
}

function renderFramePreview(textFrame, modeFrame = null) {
  const safeText = textFrame.replace(/\n/g, "\\n");
  if (modeFrame) {
    const safeMode = modeFrame.replace(/\n/g, "\\n");
    els.framePreview.textContent = `${safeMode} → ${safeText}`;
  } else {
    els.framePreview.textContent = safeText;
  }
}

function updateSelectedPreviewInfo() {
  const idx = getSelectedIndex();
  const box = boxes[idx];
  const result = sanitizeText(box.text);
  const m = getDisplayMetrics(result.text, displayOptions);

  if (m.mode === "empty") {
    els.selectedSummary.textContent = `Selected: Box ${idx + 1} • Empty (board clear hoga)`;
  } else if (m.mode === "scroll") {
    els.selectedSummary.textContent = `Selected: Box ${idx + 1} • ${m.label} • ${m.textWidth} px • ${(m.minDurationMs / 1000).toFixed(2)} s`;
  } else {
    els.selectedSummary.textContent = `Selected: Box ${idx + 1} • ${m.label} • ${m.textWidth} px`;
  }

  renderFramePreview(
    formatLine("L", result.text),
    formatModeLine(displayOptions)
  );
}

function updateBoxCountBadge() {
  const n = boxes.length;
  els.boxCount.textContent = n === 1 ? "1 box" : `${n} boxes`;
}

function syncOptionsUI() {
  const isRtl = displayOptions.direction === "R";
  els.dirRtlBtn.classList.toggle("active", isRtl);
  els.dirRtlBtn.setAttribute("aria-pressed", String(isRtl));

  els.dirLtrBtn.classList.toggle("active", !isRtl);
  els.dirLtrBtn.setAttribute("aria-pressed", String(!isRtl));

  els.blinkToggle.checked = displayOptions.blink;
  els.forceScrollToggle.checked = displayOptions.forceScroll;
}

function updateSingleBoxStats(box) {
  const refs = boxRefs.get(box.id);
  if (!refs) return;

  const result = sanitizeText(box.text);
  const len = result.text.length;

  refs.counter.textContent = `${len} / ${MAX_TEXT_LENGTH}`;
  refs.counter.className = "char-counter";
  if (result.truncated || len >= MAX_TEXT_LENGTH) {
    refs.counter.classList.add("limit");
  } else if (len >= 85) {
    refs.counter.classList.add("warn");
  }

  const warnings = [];
  if (result.removedCount > 0) {
    warnings.push(
      `${result.removedCount} non-ASCII char(s) Run par hat jayenge.`
    );
  }
  if (result.truncated) {
    warnings.push(`Max ${MAX_TEXT_LENGTH} chars — Run par trim hoga.`);
  }

  if (warnings.length > 0) {
    refs.warn.textContent = warnings.join(" ");
    refs.warn.classList.remove("hidden");
  } else {
    refs.warn.classList.add("hidden");
  }

  const m = getDisplayMetrics(result.text, displayOptions);
  if (m.mode === "empty") {
    refs.meta.textContent = "Preview: Empty";
  } else if (m.mode === "scroll") {
    refs.meta.textContent = `Preview: ${m.label} • ${m.textWidth} px • ${(m.minDurationMs / 1000).toFixed(2)} s`;
  } else {
    refs.meta.textContent = `Preview: ${m.label} • ${m.textWidth} px`;
  }
}

function refreshAllBoxStats() {
  for (const box of boxes) {
    updateSingleBoxStats(box);
  }
  updateSelectedPreviewInfo();
}

function selectBox(id) {
  if (selectedId === id) return;
  if (!boxes.some((b) => b.id === id)) return;

  selectedId = id;
  saveBoxesState();

  // In-place class/state toggle (mobile keyboard focus bilkul disturb nahi hoga)
  for (const box of boxes) {
    const refs = boxRefs.get(box.id);
    if (!refs) continue;
    const isSel = box.id === selectedId;
    refs.item.classList.toggle("selected", isSel);
    refs.radio.checked = isSel;
    refs.selectedTag.classList.toggle("hidden", !isSel);
  }

  updateSelectedPreviewInfo();
}

function renderBoxesList(focusBoxId = null) {
  els.boxesList.textContent = "";
  boxRefs.clear();

  const canRemove = boxes.length > 1;

  boxes.forEach((box, index) => {
    const isSel = box.id === selectedId;

    const item = document.createElement("div");
    item.className = isSel ? "notice-box-item selected" : "notice-box-item";

    // Header row
    const head = document.createElement("div");
    head.className = "notice-box-head";

    const selectLabel = document.createElement("label");
    selectLabel.className = "notice-select-label";

    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "selectedNoticeBox";
    radio.value = box.id;
    radio.checked = isSel;
    radio.addEventListener("change", () => {
      if (radio.checked) selectBox(box.id);
    });

    const title = document.createElement("span");
    title.className = "notice-box-title";
    title.textContent = `Box ${index + 1}`;

    const selectedTag = document.createElement("span");
    selectedTag.className = isSel ? "selected-tag" : "selected-tag hidden";
    selectedTag.textContent = "Selected";

    selectLabel.appendChild(radio);
    selectLabel.appendChild(title);
    selectLabel.appendChild(selectedTag);

    const headRight = document.createElement("div");
    headRight.className = "notice-head-right";

    const counter = document.createElement("span");
    counter.className = "char-counter";

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "btn-remove";
    removeBtn.textContent = "−";
    removeBtn.title = `Remove Box ${index + 1}`;
    removeBtn.setAttribute("aria-label", `Remove Box ${index + 1}`);
    removeBtn.disabled = !canRemove;
    removeBtn.addEventListener("click", () => removeBox(box.id));

    headRight.appendChild(counter);
    headRight.appendChild(removeBtn);

    head.appendChild(selectLabel);
    head.appendChild(headRight);

    // Textarea
    const textarea = document.createElement("textarea");
    textarea.className = "notice-textarea";
    textarea.rows = 2;
    textarea.placeholder = `Box ${index + 1} ka notice yahan likhein...`;
    textarea.spellcheck = false;
    textarea.value = box.text;

    textarea.addEventListener("focus", () => {
      selectBox(box.id);
    });

    textarea.addEventListener("input", () => {
      box.text = textarea.value;
      saveBoxesState();
      updateSingleBoxStats(box);
      if (box.id === selectedId) {
        updateSelectedPreviewInfo();
      }
    });

    // Inline warning + meta
    const warn = document.createElement("div");
    warn.className = "notice-warn hidden";
    warn.setAttribute("role", "alert");

    const meta = document.createElement("div");
    meta.className = "notice-meta";

    item.appendChild(head);
    item.appendChild(textarea);
    item.appendChild(warn);
    item.appendChild(meta);

    els.boxesList.appendChild(item);

    boxRefs.set(box.id, {
      item,
      radio,
      selectedTag,
      counter,
      textarea,
      warn,
      meta,
    });

    updateSingleBoxStats(box);
  });

  updateBoxCountBadge();
  updateSelectedPreviewInfo();

  if (focusBoxId) {
    const refs = boxRefs.get(focusBoxId);
    if (refs) {
      refs.item.scrollIntoView({ behavior: "smooth", block: "nearest" });
      refs.textarea.focus();
    }
  }
}

function addBox() {
  const newId = createBoxId();
  boxes.push({ id: newId, text: "" });
  selectedId = newId;
  saveBoxesState();
  renderBoxesList(newId);
  showBanner(
    `Box ${boxes.length} add ho gaya aur save hai. Text likh kar Run Selected dabayein.`,
    "info"
  );
}

function removeBox(id) {
  if (boxes.length <= 1) return;
  const idx = boxes.findIndex((b) => b.id === id);
  if (idx < 0) return;

  boxes.splice(idx, 1);
  if (selectedId === id) {
    const fallbackIdx = Math.min(idx, boxes.length - 1);
    selectedId = boxes[fallbackIdx].id;
  }

  saveBoxesState();
  renderBoxesList();
  showBanner("Notice box remove kar diya gaya.", "info");
}

function applyDisplayOptionChange(partial) {
  displayOptions = normalizeDisplayOptions({ ...displayOptions, ...partial });
  saveDisplayOptions();
  syncOptionsUI();
  refreshAllBoxStats();

  // Simulator live preview ko foran update karein (agar clear nahi hai)
  if (!isCleared && activeText) {
    const metrics = sim.showText(activeText, displayOptions);
    updateMetricsUI(metrics);
    setSimPill("Running", true);
  }
}

// Bluetooth UI & Manager
function updateBleUI(info) {
  if (info.state === "connecting") {
    els.connectBtn.textContent = "Connecting...";
    els.connectBtn.className = "btn btn-connect connecting";
    els.connectBtn.disabled = true;

    els.bleState.textContent = "Connecting";
    els.bleState.className = "pill pill-warn";
    els.modeSubtitle.textContent = "Bluetooth connect ho raha hai...";
    return;
  }

  if (info.state === "connected" && info.connected) {
    els.connectBtn.textContent = "Disconnect";
    els.connectBtn.className = "btn btn-connect connected";
    els.connectBtn.disabled = false;

    els.bleState.textContent = "Connected";
    els.bleState.className = "pill pill-running";
    els.modeSubtitle.textContent = `Connected • ${info.deviceName}`;

    els.bleDeviceInfo.textContent = `${info.deviceName} • ${info.profileName} | Service: ${shortUuid(info.serviceUuid)} | Write: ${shortUuid(info.writeCharUuid)}`;
    return;
  }

  els.connectBtn.textContent = "Connect";
  els.connectBtn.className = "btn btn-connect";
  els.connectBtn.disabled = false;

  els.bleState.textContent = "Disconnected";
  els.bleState.className = "pill pill-idle";
  els.modeSubtitle.textContent = "Simulator Mode (Disconnected)";
  els.bleDeviceInfo.textContent =
    "Koi device connected nahi. Upar Connect dabaa kar BLE HC-05 V3.0 select karein.";
}

const ble = new BleManager({
  onStateChange: updateBleUI,
  onLog: appendLog,
});

// Load saved optional custom Service UUID
try {
  const saved = localStorage.getItem(STORAGE_UUID_KEY);
  if (saved) els.customServiceInput.value = saved;
} catch (_) {
  // ignore storage errors
}

els.customServiceInput.addEventListener("input", () => {
  try {
    localStorage.setItem(STORAGE_UUID_KEY, els.customServiceInput.value.trim());
  } catch (_) {
    // ignore storage errors
  }
});

// Event Listeners
els.dirRtlBtn.addEventListener("click", () => {
  applyDisplayOptionChange({ direction: "R" });
});

els.dirLtrBtn.addEventListener("click", () => {
  applyDisplayOptionChange({ direction: "L" });
});

els.blinkToggle.addEventListener("change", () => {
  applyDisplayOptionChange({ blink: els.blinkToggle.checked });
});

els.forceScrollToggle.addEventListener("change", () => {
  applyDisplayOptionChange({ forceScroll: els.forceScrollToggle.checked });
});

els.addBoxBtn.addEventListener("click", addBox);

els.connectBtn.addEventListener("click", async () => {
  if (ble.connected) {
    ble.disconnect();
    showBanner("Bluetooth disconnect kar diya gaya.", "info");
    return;
  }

  try {
    const customUuid = els.customServiceInput.value.trim();
    const info = await ble.connect(customUuid);
    showBanner(
      `Connected to ${info.deviceName || "BLE Device"}! Ab Run Selected dabayein.`,
      "ok"
    );
  } catch (err) {
    updateBleUI({ state: "disconnected", connected: false });

    if (err?.name === "NotFoundError") {
      appendLog("Device picker band ho gaya (koi device select nahi hua).", "warn");
      showBanner(
        "Device select nahi hua. Dobara Connect dabaa kar apna module chunein.",
        "info"
      );
      return;
    }

    const msg = err?.message || "Bluetooth connect nahi ho saka.";
    appendLog(`Error: ${msg}`, "error");
    showBanner(msg, "error");
  }
});

els.runBtn.addEventListener("click", async () => {
  const idx = getSelectedIndex();
  const box = boxes[idx];
  const sanitized = sanitizeText(box.text);

  box.text = sanitized.text;
  saveBoxesState();

  const refs = boxRefs.get(box.id);
  if (refs && refs.textarea.value !== sanitized.text) {
    refs.textarea.value = sanitized.text;
  }
  updateSingleBoxStats(box);

  activeText = sanitized.text;
  isCleared = !sanitized.text;

  const metrics = sim.showText(sanitized.text, displayOptions);
  updateMetricsUI(metrics);
  setSimPill(sanitized.text ? "Running" : "Cleared", Boolean(sanitized.text));

  const modeFrame = formatModeLine(displayOptions);
  const textFrame = formatLine("L", sanitized.text);
  renderFramePreview(textFrame, modeFrame);

  if (!ble.connected) {
    showBanner(
      `Simulator par Box ${idx + 1} chal raha hai. Asli LED board par bhejne ke liye pehle Connect karein.`,
      "info"
    );
    return;
  }

  try {
    els.runBtn.disabled = true;
    await ble.sendLine(modeFrame);
    await delay(40);
    await ble.sendLine(textFrame);
    showBanner(
      `Sent Box ${idx + 1}: ${modeFrame.replace(/\n$/, "\\n")} → ${textFrame.replace(/\n$/, "\\n")}`,
      "ok"
    );
  } catch (err) {
    const msg = err?.message || "Send failed.";
    appendLog(`TX Error: ${msg}`, "error");
    showBanner(`Send failed: ${msg}`, "error");
  } finally {
    els.runBtn.disabled = false;
  }
});

els.stopBtn.addEventListener("click", async () => {
  activeText = "";
  isCleared = true;

  const metrics = sim.clear();
  updateMetricsUI(metrics);
  setSimPill("Cleared", false);

  const frame = formatLine("L", "");
  renderFramePreview(frame);

  if (!ble.connected) {
    showBanner("Simulator clear ho gaya (saved boxes mehfooz hain).", "info");
    return;
  }

  try {
    els.stopBtn.disabled = true;
    await ble.sendLine(frame);
    showBanner("Board clear command bhej diya (L:\\n). Saved boxes mehfooz hain.", "ok");
  } catch (err) {
    const msg = err?.message || "Clear send failed.";
    appendLog(`TX Error: ${msg}`, "error");
    showBanner(`Clear failed: ${msg}`, "error");
  } finally {
    els.stopBtn.disabled = false;
  }
});

els.clearLogBtn.addEventListener("click", () => {
  els.bleLog.textContent = "";
  appendLog("Log cleared.", "info");
});

// Initial Startup
syncOptionsUI();
renderBoxesList();

const startupBox = getSelectedBox();
const initialSanitized = sanitizeText(startupBox.text);
activeText = initialSanitized.text;
isCleared = !initialSanitized.text;

const initialMetrics = sim.showText(initialSanitized.text, displayOptions);
updateMetricsUI(initialMetrics);
setSimPill(initialSanitized.text ? "Running" : "Idle", Boolean(initialSanitized.text));

if (!ble.isSupported()) {
  appendLog("Web Bluetooth API is browser mein available nahi hai.", "warn");
  showBanner(
    "Bluetooth sirf Chrome browser + HTTPS vercel.app link par chalta hai (WhatsApp ke andar wala browser nahi).",
    "error"
  );
}
