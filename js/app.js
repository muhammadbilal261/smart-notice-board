import {
  BOARD_WIDTH,
  BOARD_HEIGHT,
  MAX_TEXT_LENGTH,
  SCROLL_STEP_MS,
  SCROLL_DIRECTION,
  sanitizeText,
  getDisplayMetrics,
  formatLine,
} from "./protocol.js?v=3";
import { BleManager, shortUuid } from "./bluetooth.js?v=3";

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
    this.metrics = getDisplayMetrics("");
    this.rafId = null;
    this.scrollStartMs = 0;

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

  showText(text) {
    this.stopAnimation();
    this.text = text;
    this.metrics = getDisplayMetrics(text);
    this.clearBuffer();

    if (!text) {
      this.renderBuffer();
      return this.metrics;
    }

    const { mode, scale, textWidth } = this.metrics;
    const textHeight = 7 * scale;
    const startY = Math.floor((BOARD_HEIGHT - textHeight) / 2);

    if (mode === "scale1" || mode === "scale2") {
      const startX = Math.floor((BOARD_WIDTH - textWidth) / 2);
      this.drawTextToBuffer(text, startX, startY, scale);
      this.renderBuffer();
      return this.metrics;
    }

    // Scroll mode (repeat continuously)
    const totalSteps = BOARD_WIDTH + textWidth;
    this.scrollStartMs = performance.now();

    const stepFrame = (now) => {
      const elapsed = now - this.scrollStartMs;
      const offset = Math.floor(elapsed / SCROLL_STEP_MS) % totalSteps;
      const startX =
        SCROLL_DIRECTION === -1
          ? BOARD_WIDTH - offset
          : -textWidth + offset;

      this.clearBuffer();
      this.drawTextToBuffer(this.text, startX, startY, scale);
      this.renderBuffer();
      this.rafId = requestAnimationFrame(stepFrame);
    };

    this.rafId = requestAnimationFrame(stepFrame);
    return this.metrics;
  }

  clear() {
    return this.showText("");
  }
}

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
  textInput: document.getElementById("textInput"),
  charCounter: document.getElementById("charCounter"),
  sanitizeWarn: document.getElementById("sanitizeWarn"),
  liveEstimate: document.getElementById("liveEstimate"),
  runBtn: document.getElementById("runBtn"),
  stopBtn: document.getElementById("stopBtn"),
  bleState: document.getElementById("bleState"),
  bleDeviceInfo: document.getElementById("bleDeviceInfo"),
  customServiceInput: document.getElementById("customServiceInput"),
  clearLogBtn: document.getElementById("clearLogBtn"),
  bleLog: document.getElementById("bleLog"),
};

const STORAGE_UUID_KEY = "snb_custom_service_uuid";
const MAX_LOG_LINES = 80;
const sim = new LedMatrix(els.ledCanvas);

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

function renderFrameText(line) {
  els.framePreview.textContent = line.replace(/\n/g, "\\n");
}

function updateMetricsUI(metrics) {
  els.metaMode.textContent = metrics.label;
  els.metaWidth.textContent = `${metrics.textWidth} px`;
  els.metaScrollTime.textContent = formatScrollTime(metrics);
}

function updateLiveInputUI() {
  const result = sanitizeText(els.textInput.value);
  const len = result.text.length;

  els.charCounter.textContent = `${len} / ${MAX_TEXT_LENGTH}`;
  els.charCounter.className = "char-counter";
  if (result.truncated || len >= MAX_TEXT_LENGTH) {
    els.charCounter.classList.add("limit");
  } else if (len >= 85) {
    els.charCounter.classList.add("warn");
  }

  const warnings = [];
  if (result.removedCount > 0) {
    warnings.push(
      `${result.removedCount} non-ASCII character(s) (emoji/symbol) Run par hat jayenge.`
    );
  }
  if (result.truncated) {
    warnings.push(
      `Text ${MAX_TEXT_LENGTH} characters se lamba hai — Run par trim ho jayega.`
    );
  }

  if (warnings.length > 0) {
    els.sanitizeWarn.textContent = warnings.join(" ");
    els.sanitizeWarn.classList.remove("hidden");
  } else {
    els.sanitizeWarn.classList.add("hidden");
  }

  const m = getDisplayMetrics(result.text);
  if (m.mode === "scroll") {
    els.liveEstimate.textContent = `Preview: ${m.label} • ${m.textWidth} px • ${(m.minDurationMs / 1000).toFixed(2)} s`;
  } else if (m.mode === "empty") {
    els.liveEstimate.textContent = "Preview: Empty (board clear hoga)";
  } else {
    els.liveEstimate.textContent = `Preview: ${m.label} • ${m.textWidth} px`;
  }
}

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

els.connectBtn.addEventListener("click", async () => {
  if (ble.connected) {
    ble.disconnect();
    showBanner("Bluetooth disconnect kar diya gaya.", "info");
    return;
  }

  try {
    const customUuid = els.customServiceInput.value.trim();
    const info = await ble.connect(customUuid);
    showBanner(`Connected to ${info.deviceName || "BLE Device"}! Ab Run dabayein.`, "ok");
  } catch (err) {
    updateBleUI({ state: "disconnected", connected: false });

    if (err?.name === "NotFoundError") {
      appendLog("Device picker band ho gaya (koi device select nahi hua).", "warn");
      showBanner("Device select nahi hua. Dobara Connect dabaa kar apna module chunein.", "info");
      return;
    }

    const msg = err?.message || "Bluetooth connect nahi ho saka.";
    appendLog(`Error: ${msg}`, "error");
    showBanner(msg, "error");
  }
});

els.runBtn.addEventListener("click", async () => {
  const sanitized = sanitizeText(els.textInput.value);
  els.textInput.value = sanitized.text;
  updateLiveInputUI();

  const metrics = sim.showText(sanitized.text);
  updateMetricsUI(metrics);
  setSimPill(sanitized.text ? "Running" : "Cleared", Boolean(sanitized.text));

  const frame = formatLine("L", sanitized.text);
  renderFrameText(frame);

  if (!ble.connected) {
    showBanner(
      "Simulator chal raha hai. Asli LED board par bhejne ke liye pehle Connect karein.",
      "info"
    );
    return;
  }

  try {
    els.runBtn.disabled = true;
    await ble.sendLine(frame);
    showBanner(`Sent to STM32: ${frame.replace(/\n$/, "\\n")}`, "ok");
  } catch (err) {
    const msg = err?.message || "Send failed.";
    appendLog(`TX Error: ${msg}`, "error");
    showBanner(`Send failed: ${msg}`, "error");
  } finally {
    els.runBtn.disabled = false;
  }
});

els.stopBtn.addEventListener("click", async () => {
  const metrics = sim.clear();
  updateMetricsUI(metrics);
  setSimPill("Cleared", false);

  const frame = formatLine("L", "");
  renderFrameText(frame);

  if (!ble.connected) {
    showBanner("Simulator clear ho gaya (frame L:\\n).", "info");
    return;
  }

  try {
    els.stopBtn.disabled = true;
    await ble.sendLine(frame);
    showBanner("Board clear command bhej diya (L:\\n).", "ok");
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

els.textInput.addEventListener("input", updateLiveInputUI);

// Initial startup
const initial = sanitizeText(els.textInput.value);
const initialMetrics = sim.showText(initial.text);
updateMetricsUI(initialMetrics);
renderFrameText(formatLine("L", initial.text));
setSimPill(initial.text ? "Running" : "Idle", Boolean(initial.text));
updateLiveInputUI();

if (!ble.isSupported()) {
  appendLog("Web Bluetooth API is browser mein available nahi hai.", "warn");
  showBanner(
    "Bluetooth sirf Chrome browser + HTTPS vercel.app link par chalta hai (WhatsApp ke andar wala browser nahi).",
    "error"
  );
}
