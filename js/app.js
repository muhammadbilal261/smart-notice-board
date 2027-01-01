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

async function fetchWithTimeout(url, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

function weatherCodeLabel(code) {
  const c = Number(code);
  if (c === 0) return "CLEAR";
  if (c === 1) return "MOSTLY CLEAR";
  if (c === 2) return "PARTLY CLOUDY";
  if (c === 3) return "CLOUDY";
  if (c === 45 || c === 48) return "FOG";
  if (c >= 51 && c <= 57) return "DRIZZLE";
  if (c >= 61 && c <= 67) return "RAIN";
  if (c >= 71 && c <= 77) return "SNOW";
  if (c >= 80 && c <= 82) return "SHOWERS";
  if (c === 85 || c === 86) return "SNOW SHOWER";
  if (c >= 95 && c <= 99) return "STORM";
  return "";
}

function getByJsonPath(data, rawPath) {
  const path = String(rawPath ?? "").trim();
  if (!path) return data;

  const tokens = path
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .map((t) => t.trim())
    .filter(Boolean);

  let current = data;
  for (const key of tokens) {
    if (current === null || current === undefined) return undefined;
    if (typeof current !== "object") return undefined;
    current = current[key];
  }
  return current;
}

function formatExtractedValue(val) {
  if (val === null || val === undefined) return "";
  if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
    return String(val);
  }
  if (Array.isArray(val)) {
    return val
      .slice(0, 6)
      .map((item) =>
        typeof item === "object" && item !== null ? JSON.stringify(item) : String(item)
      )
      .join(", ");
  }
  // Object: short key=value pairs so LED output stays readable
  const entries = Object.entries(val).slice(0, 6);
  return entries
    .map(([k, v]) => {
      const shown = typeof v === "object" && v !== null ? JSON.stringify(v) : String(v);
      return `${k}=${shown}`;
    })
    .join(" ");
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
const STORAGE_API_KEY = "snb_api_config_v1";
const MAX_LOG_LINES = 80;

const DEFAULT_API_CONFIG = {
  mode: "weather",
  city: "Kala Shah Kaku",
  label: "KSK",
  incTemp: true,
  incHum: true,
  incWind: true,
  incCond: true,
  lat: "31.74",
  lon: "74.25",
  customUrl: "",
  jsonPath: "",
  prefix: "",
  suffix: "",
  intervalSec: 0,
  keepScreenOn: false,
};

// DOM Elements
const els = {
  welcomeView: document.getElementById("welcomeView"),
  openAppBtn: document.getElementById("openAppBtn"),
  dashboardView: document.getElementById("dashboardView"),
  backHomeBtn: document.getElementById("backHomeBtn"),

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

  apiStatus: document.getElementById("apiStatus"),
  apiModeWeatherBtn: document.getElementById("apiModeWeatherBtn"),
  apiModeCustomBtn: document.getElementById("apiModeCustomBtn"),
  apiWeatherPanel: document.getElementById("apiWeatherPanel"),
  apiCityInput: document.getElementById("apiCityInput"),
  apiLabelInput: document.getElementById("apiLabelInput"),
  apiIncTemp: document.getElementById("apiIncTemp"),
  apiIncHum: document.getElementById("apiIncHum"),
  apiIncWind: document.getElementById("apiIncWind"),
  apiIncCond: document.getElementById("apiIncCond"),
  apiLatInput: document.getElementById("apiLatInput"),
  apiLonInput: document.getElementById("apiLonInput"),
  apiCustomPanel: document.getElementById("apiCustomPanel"),
  apiUrlInput: document.getElementById("apiUrlInput"),
  apiJsonPathInput: document.getElementById("apiJsonPathInput"),
  apiPrefixInput: document.getElementById("apiPrefixInput"),
  apiSuffixInput: document.getElementById("apiSuffixInput"),
  apiIntervalSelect: document.getElementById("apiIntervalSelect"),
  apiWakeLockToggle: document.getElementById("apiWakeLockToggle"),
  apiResultBox: document.getElementById("apiResultBox"),
  apiFetchBtn: document.getElementById("apiFetchBtn"),
  apiStopAutoBtn: document.getElementById("apiStopAutoBtn"),

  bleState: document.getElementById("bleState"),
  bleDeviceInfo: document.getElementById("bleDeviceInfo"),
  customServiceInput: document.getElementById("customServiceInput"),
  clearLogBtn: document.getElementById("clearLogBtn"),
  bleLog: document.getElementById("bleLog"),
};

// State Loaders / Savers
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
        const loaded = parsed.boxes.map((b) => ({
          id: typeof b?.id === "string" && b.id ? b.id : createBoxId(),
          text: typeof b?.text === "string" ? b.text : "",
        }));
        const hasSelected = loaded.some((b) => b.id === parsed.selectedId);
        return {
          boxes: loaded,
          selectedId: hasSelected ? parsed.selectedId : loaded[0].id,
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

function loadApiConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_API_KEY);
    if (!raw) return { ...DEFAULT_API_CONFIG };
    const p = JSON.parse(raw);
    const allowedIntervals = new Set([0, 30, 60, 300, 600]);
    const intervalNum = Number(p?.intervalSec);
    return {
      mode: p?.mode === "custom" ? "custom" : "weather",
      city: typeof p?.city === "string" ? p.city : DEFAULT_API_CONFIG.city,
      label: typeof p?.label === "string" ? p.label : DEFAULT_API_CONFIG.label,
      incTemp: p?.incTemp !== undefined ? Boolean(p.incTemp) : true,
      incHum: p?.incHum !== undefined ? Boolean(p.incHum) : true,
      incWind: p?.incWind !== undefined ? Boolean(p.incWind) : true,
      incCond: p?.incCond !== undefined ? Boolean(p.incCond) : true,
      lat: typeof p?.lat === "string" ? p.lat : DEFAULT_API_CONFIG.lat,
      lon: typeof p?.lon === "string" ? p.lon : DEFAULT_API_CONFIG.lon,
      customUrl: typeof p?.customUrl === "string" ? p.customUrl : "",
      jsonPath: typeof p?.jsonPath === "string" ? p.jsonPath : "",
      prefix: typeof p?.prefix === "string" ? p.prefix : "",
      suffix: typeof p?.suffix === "string" ? p.suffix : "",
      intervalSec: allowedIntervals.has(intervalNum) ? intervalNum : 0,
      keepScreenOn: Boolean(p?.keepScreenOn),
    };
  } catch (_) {
    return { ...DEFAULT_API_CONFIG };
  }
}

function saveApiConfig() {
  try {
    localStorage.setItem(STORAGE_API_KEY, JSON.stringify(apiConfig));
  } catch (_) {
    // ignore storage errors
  }
}

// App State
let displayOptions = loadDisplayOptions();
const initialBoxesState = loadSavedBoxesState();
let boxes = initialBoxesState.boxes;
let selectedId = initialBoxesState.selectedId;
let apiConfig = loadApiConfig();

let activeText = "";
let isCleared = false;
let apiTimerId = null;
let apiBusy = false;
let wakeLockSentinel = null;
const geocodeCache = new Map();

const boxRefs = new Map(); // id -> DOM refs
const sim = new LedMatrix(els.ledCanvas);

// View Navigation (Welcome <-> Dashboard)
function openDashboardView() {
  els.welcomeView.classList.add("hidden");
  els.dashboardView.classList.remove("hidden");
  window.scrollTo(0, 0);
  sim.renderBuffer();
}

function openWelcomeView() {
  els.dashboardView.classList.add("hidden");
  els.welcomeView.classList.remove("hidden");
  window.scrollTo(0, 0);
}

els.openAppBtn.addEventListener("click", openDashboardView);
els.backHomeBtn.addEventListener("click", openWelcomeView);

// General Helpers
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

function setApiPill(label, style = "idle") {
  const allowed = {
    idle: "pill pill-idle",
    running: "pill pill-running",
    warn: "pill pill-warn",
    error: "pill pill-error",
  };
  els.apiStatus.textContent = label;
  els.apiStatus.className = allowed[style] || allowed.idle;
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

// ================= SCREEN WAKE LOCK (Keep Screen On) =================
async function requestWakeLock() {
  if (!apiConfig.keepScreenOn) return;
  if (!("wakeLock" in navigator)) {
    appendLog("Keep Screen On is browser mein supported nahi hai.", "warn");
    return;
  }
  try {
    if (wakeLockSentinel) return;
    wakeLockSentinel = await navigator.wakeLock.request("screen");
    wakeLockSentinel.addEventListener("release", () => {
      wakeLockSentinel = null;
    });
    appendLog("Screen Wake Lock ON.", "info");
  } catch (err) {
    appendLog(`Wake Lock nahi mil saka: ${err?.message || err}`, "warn");
  }
}

async function releaseWakeLock() {
  if (!wakeLockSentinel) return;
  try {
    await wakeLockSentinel.release();
  } catch (_) {
    // ignore
  }
  wakeLockSentinel = null;
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && apiConfig.keepScreenOn) {
    requestWakeLock();
  }
});

// ================= API LIVE DATA (Weather / Custom URL) =================
function syncApiUI() {
  const isWeather = apiConfig.mode === "weather";

  els.apiModeWeatherBtn.classList.toggle("active", isWeather);
  els.apiModeWeatherBtn.setAttribute("aria-pressed", String(isWeather));

  els.apiModeCustomBtn.classList.toggle("active", !isWeather);
  els.apiModeCustomBtn.setAttribute("aria-pressed", String(!isWeather));

  els.apiWeatherPanel.classList.toggle("hidden", !isWeather);
  els.apiCustomPanel.classList.toggle("hidden", isWeather);

  els.apiCityInput.value = apiConfig.city;
  els.apiLabelInput.value = apiConfig.label;
  els.apiIncTemp.checked = apiConfig.incTemp;
  els.apiIncHum.checked = apiConfig.incHum;
  els.apiIncWind.checked = apiConfig.incWind;
  els.apiIncCond.checked = apiConfig.incCond;
  els.apiLatInput.value = apiConfig.lat;
  els.apiLonInput.value = apiConfig.lon;

  els.apiUrlInput.value = apiConfig.customUrl;
  els.apiJsonPathInput.value = apiConfig.jsonPath;
  els.apiPrefixInput.value = apiConfig.prefix;
  els.apiSuffixInput.value = apiConfig.suffix;

  els.apiIntervalSelect.value = String(apiConfig.intervalSec);
  els.apiWakeLockToggle.checked = apiConfig.keepScreenOn;
}

function readApiInputsIntoConfig() {
  apiConfig.city = els.apiCityInput.value.trim();
  apiConfig.label = els.apiLabelInput.value.trim();
  apiConfig.incTemp = els.apiIncTemp.checked;
  apiConfig.incHum = els.apiIncHum.checked;
  apiConfig.incWind = els.apiIncWind.checked;
  apiConfig.incCond = els.apiIncCond.checked;
  apiConfig.lat = els.apiLatInput.value.trim();
  apiConfig.lon = els.apiLonInput.value.trim();

  apiConfig.customUrl = els.apiUrlInput.value.trim();
  apiConfig.jsonPath = els.apiJsonPathInput.value.trim();
  apiConfig.prefix = els.apiPrefixInput.value;
  apiConfig.suffix = els.apiSuffixInput.value;

  apiConfig.intervalSec = Number(els.apiIntervalSelect.value) || 0;
  apiConfig.keepScreenOn = els.apiWakeLockToggle.checked;
  saveApiConfig();
}

async function resolveCityCoordinates(city, fallbackLatStr, fallbackLonStr) {
  const fbLat = Number(fallbackLatStr);
  const fbLon = Number(fallbackLonStr);
  const hasFallback = Number.isFinite(fbLat) && Number.isFinite(fbLon);

  if (!city) {
    if (hasFallback) {
      return { lat: fbLat, lon: fbLon, place: "Custom Coords", usedFallback: false };
    }
    throw new Error("City name ya manual Latitude/Longitude likhein.");
  }

  const key = city.toLowerCase();
  if (geocodeCache.has(key)) {
    return geocodeCache.get(key);
  }

  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
    const res = await fetchWithTimeout(geoUrl, 10000);
    if (!res.ok) throw new Error(`Geocoding HTTP ${res.status}`);
    const data = await res.json();
    const first = Array.isArray(data?.results) ? data.results[0] : null;
    if (
      first &&
      Number.isFinite(Number(first.latitude)) &&
      Number.isFinite(Number(first.longitude))
    ) {
      const resolved = {
        lat: Number(first.latitude),
        lon: Number(first.longitude),
        place: first.name || city,
        usedFallback: false,
      };
      geocodeCache.set(key, resolved);
      return resolved;
    }
  } catch (err) {
    appendLog(`City lookup fallback (${city}): ${err?.message || err}`, "warn");
  }

  if (hasFallback) {
    return { lat: fbLat, lon: fbLon, place: city, usedFallback: true };
  }

  throw new Error(`"${city}" ke coordinates nahi mile. Manual Lat/Lon enter karein.`);
}

async function fetchWeatherMessage() {
  if (
    !apiConfig.incTemp &&
    !apiConfig.incHum &&
    !apiConfig.incWind &&
    !apiConfig.incCond
  ) {
    throw new Error("Kam az kam 1 weather field select karein (Temp, Humidity, Wind, ya Condition).");
  }

  const coords = await resolveCityCoordinates(
    apiConfig.city,
    apiConfig.lat,
    apiConfig.lon
  );

  const weatherUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(coords.lat)}` +
    `&longitude=${encodeURIComponent(coords.lon)}` +
    `&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m`;

  const res = await fetchWithTimeout(weatherUrl, 12000);
  if (!res.ok) {
    throw new Error(`Weather API error (HTTP ${res.status}).`);
  }

  const data = await res.json();
  const cur = data?.current;
  if (!cur) {
    throw new Error("Weather response mein 'current' data nahi mila.");
  }

  const parts = [];
  if (apiConfig.incTemp && cur.temperature_2m !== undefined) {
    parts.push(`${Math.round(Number(cur.temperature_2m))}C`);
  }
  if (apiConfig.incHum && cur.relative_humidity_2m !== undefined) {
    parts.push(`HUM ${Math.round(Number(cur.relative_humidity_2m))}%`);
  }
  if (apiConfig.incWind && cur.wind_speed_10m !== undefined) {
    parts.push(`WIND ${Math.round(Number(cur.wind_speed_10m))}KM/H`);
  }
  if (apiConfig.incCond && cur.weather_code !== undefined) {
    const cond = weatherCodeLabel(cur.weather_code);
    if (cond) parts.push(cond);
  }

  if (parts.length === 0) {
    throw new Error("Weather fields empty aaye.");
  }

  const labelClean = sanitizeText(apiConfig.label).text.trim();
  const body = labelClean ? `${labelClean}: ${parts.join(" | ")}` : parts.join(" | ");
  const sanitized = sanitizeText(body);

  const note = coords.usedFallback
    ? `Weather (Fallback ${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)})`
    : `Weather (${coords.place})`;

  return {
    text: sanitized.text,
    sourceNote: note,
    truncated: sanitized.truncated,
  };
}

async function fetchCustomApiMessage() {
  const url = apiConfig.customUrl.trim();
  if (!url) {
    throw new Error("Custom API URL box khali hai.");
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch (_) {
    throw new Error("API URL sahi format mein nahi hai (https://... se shuru karein).");
  }

  const isLocalHttp =
    parsedUrl.protocol === "http:" &&
    (parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1");
  if (parsedUrl.protocol !== "https:" && !isLocalHttp) {
    throw new Error("Vercel HTTPS page par sirf https:// API URLs chalte hain.");
  }

  const res = await fetchWithTimeout(url, 12000);
  if (!res.ok) {
    throw new Error(`API HTTP ${res.status} error.`);
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const rawText = (await res.text()).trim();
  if (!rawText) {
    throw new Error("API ne khali response diya.");
  }

  let extracted = rawText;
  const looksJson =
    contentType.includes("application/json") ||
    rawText.startsWith("{") ||
    rawText.startsWith("[");

  if (looksJson) {
    let jsonData = null;
    try {
      jsonData = JSON.parse(rawText);
    } catch (_) {
      jsonData = null;
    }
    if (jsonData !== null) {
      if (apiConfig.jsonPath) {
        const found = getByJsonPath(jsonData, apiConfig.jsonPath);
        if (found === undefined) {
          throw new Error(`JSON path "${apiConfig.jsonPath}" response mein nahi mila.`);
        }
        extracted = formatExtractedValue(found);
      } else {
        extracted = formatExtractedValue(jsonData);
      }
    }
  }

  const combined = `${apiConfig.prefix}${extracted}${apiConfig.suffix}`.trim();
  const sanitized = sanitizeText(combined);
  if (!sanitized.text) {
    throw new Error("Extracted data empty ya non-ASCII tha.");
  }

  return {
    text: sanitized.text,
    sourceNote: `Custom API (${parsedUrl.hostname})`,
    truncated: sanitized.truncated,
  };
}

function stopApiAutoRefresh(silent = false) {
  if (apiTimerId !== null) {
    clearInterval(apiTimerId);
    apiTimerId = null;
  }
  els.apiStopAutoBtn.disabled = true;
  if (!silent) {
    setApiPill("Stopped", "idle");
    appendLog("API auto-refresh rok diya gaya.", "info");
    showBanner("API auto-refresh band kar diya gaya.", "info");
  }
}

function startApiAutoRefreshIfNeeded() {
  if (apiTimerId !== null) {
    clearInterval(apiTimerId);
    apiTimerId = null;
  }

  if (apiConfig.intervalSec > 0) {
    apiTimerId = setInterval(() => {
      runApiFetchAndSend(true);
    }, apiConfig.intervalSec * 1000);
    els.apiStopAutoBtn.disabled = false;
  } else {
    els.apiStopAutoBtn.disabled = true;
  }
}

async function runApiFetchAndSend(isAuto = false) {
  if (apiBusy) return;
  apiBusy = true;

  readApiInputsIntoConfig();
  els.apiFetchBtn.disabled = true;
  setApiPill("Fetching...", "warn");

  try {
    const result =
      apiConfig.mode === "weather"
        ? await fetchWeatherMessage()
        : await fetchCustomApiMessage();

    activeText = result.text;
    isCleared = !result.text;

    const metrics = sim.showText(result.text, displayOptions);
    updateMetricsUI(metrics);
    setSimPill(result.text ? "Running" : "Idle", Boolean(result.text));

    const modeFrame = formatModeLine(displayOptions);
    const textFrame = formatLine("L", result.text);
    renderFramePreview(textFrame, modeFrame);

    const timeStr = new Date().toTimeString().slice(0, 8);
    const truncNote = result.truncated ? " [98 char limit]" : "";
    const autoNote =
      apiConfig.intervalSec > 0 ? ` • Auto: ${apiConfig.intervalSec}s` : "";

    if (ble.connected) {
      await ble.sendLine(modeFrame);
      await delay(40);
      await ble.sendLine(textFrame);
      setApiPill(apiConfig.intervalSec > 0 ? "Auto On" : "Synced", "running");
      els.apiResultBox.textContent = `[${timeStr}] ${result.sourceNote} → Sent: "${result.text}"${truncNote}${autoNote}`;
      if (!isAuto) {
        showBanner(`API data board par bhej diya: "${result.text}"`, "ok");
      }
    } else {
      setApiPill(apiConfig.intervalSec > 0 ? "Auto (Sim)" : "Preview", "running");
      els.apiResultBox.textContent = `[${timeStr}] ${result.sourceNote} → Preview: "${result.text}"${truncNote}${autoNote} (Board par bhejne ke liye Connect karein)`;
      if (!isAuto) {
        showBanner(`API data fetched (simulator): "${result.text}"`, "info");
      }
    }

    appendLog(`API ← ${result.sourceNote}: ${result.text}`, "rx");
    if (!isAuto) {
      startApiAutoRefreshIfNeeded();
    }
  } catch (err) {
    let msg = err?.message || "API fetch fail ho gayi.";
    if (err?.name === "AbortError") {
      msg = "API request timeout ho gayi (12s). Internet check karein.";
    } else if (err?.name === "TypeError" && /fetch/i.test(msg)) {
      msg = "Fetch block ho gayi (CORS issue, offline, ya galat URL).";
    }
    setApiPill("Error", "error");
    els.apiResultBox.textContent = `Error: ${msg}`;
    appendLog(`API Error: ${msg}`, "error");
    if (!isAuto) {
      showBanner(`API Error: ${msg}`, "error");
    }
  } finally {
    apiBusy = false;
    els.apiFetchBtn.disabled = false;
  }
}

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

// Display Option Listeners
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

// API Listeners
els.apiModeWeatherBtn.addEventListener("click", () => {
  apiConfig.mode = "weather";
  saveApiConfig();
  syncApiUI();
});

els.apiModeCustomBtn.addEventListener("click", () => {
  apiConfig.mode = "custom";
  saveApiConfig();
  syncApiUI();
});

[
  els.apiCityInput,
  els.apiLabelInput,
  els.apiLatInput,
  els.apiLonInput,
  els.apiUrlInput,
  els.apiJsonPathInput,
  els.apiPrefixInput,
  els.apiSuffixInput,
].forEach((inputEl) => {
  inputEl.addEventListener("input", readApiInputsIntoConfig);
});

[els.apiIncTemp, els.apiIncHum, els.apiIncWind, els.apiIncCond].forEach((cb) => {
  cb.addEventListener("change", readApiInputsIntoConfig);
});

els.apiIntervalSelect.addEventListener("change", () => {
  readApiInputsIntoConfig();
  if (apiConfig.intervalSec === 0 && apiTimerId !== null) {
    stopApiAutoRefresh(false);
  } else if (apiTimerId !== null) {
    startApiAutoRefreshIfNeeded();
    setApiPill("Auto On", "running");
    showBanner(`Auto-refresh update ho gaya: har ${apiConfig.intervalSec}s.`, "info");
  }
});

els.apiWakeLockToggle.addEventListener("change", async () => {
  readApiInputsIntoConfig();
  if (apiConfig.keepScreenOn) {
    await requestWakeLock();
  } else {
    await releaseWakeLock();
  }
});

els.apiFetchBtn.addEventListener("click", () => runApiFetchAndSend(false));
els.apiStopAutoBtn.addEventListener("click", () => stopApiAutoRefresh(false));

// Bluetooth & Run / Stop Listeners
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
      `Connected to ${info.deviceName || "BLE Device"}! Ab Run Selected ya Fetch & Send dabayein.`,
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
  const hadAuto = apiTimerId !== null;
  if (hadAuto) {
    stopApiAutoRefresh(true);
    setApiPill("Stopped", "idle");
  }

  activeText = "";
  isCleared = true;

  const metrics = sim.clear();
  updateMetricsUI(metrics);
  setSimPill("Cleared", false);

  const frame = formatLine("L", "");
  renderFramePreview(frame);

  if (!ble.connected) {
    showBanner(
      hadAuto
        ? "Simulator clear ho gaya aur API auto-refresh band ho gaya."
        : "Simulator clear ho gaya (saved boxes mehfooz hain).",
      "info"
    );
    return;
  }

  try {
    els.stopBtn.disabled = true;
    await ble.sendLine(frame);
    showBanner(
      hadAuto
        ? "Board clear ho gaya (L:\\n) aur API auto-refresh band ho gaya."
        : "Board clear command bhej diya (L:\\n). Saved boxes mehfooz hain.",
      "ok"
    );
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
syncApiUI();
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
