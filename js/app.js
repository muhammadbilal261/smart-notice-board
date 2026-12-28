import {
  MAX_TEXT_LENGTH,
  sanitizeText,
  getDisplayMetrics,
  formatLine,
} from "./protocol.js";
import { LedSimulator } from "./simulator.js";

const ledCanvas = document.getElementById("ledCanvas");
const textInput = document.getElementById("textInput");
const charCounter = document.getElementById("charCounter");
const sanitizeWarn = document.getElementById("sanitizeWarn");
const liveEstimate = document.getElementById("liveEstimate");
const runBtn = document.getElementById("runBtn");
const stopBtn = document.getElementById("stopBtn");
const connectBtn = document.getElementById("connectBtn");
const noticeBanner = document.getElementById("noticeBanner");

const simState = document.getElementById("simState");
const metaMode = document.getElementById("metaMode");
const metaWidth = document.getElementById("metaWidth");
const metaScrollTime = document.getElementById("metaScrollTime");
const framePreview = document.getElementById("framePreview");

let bannerTimer = null;

function showBanner(message) {
  noticeBanner.textContent = message;
  noticeBanner.classList.remove("hidden");
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => {
    noticeBanner.classList.add("hidden");
  }, 4500);
}

function updateActiveUI({ text, metrics }) {
  metaMode.textContent = metrics.label;
  metaWidth.textContent = `${metrics.textWidth} px`;

  if (metrics.mode === "scroll") {
    metaScrollTime.textContent = `${(metrics.minDurationMs / 1000).toFixed(2)} s`;
  } else if (metrics.mode === "empty") {
    metaScrollTime.textContent = "Cleared";
  } else {
    metaScrollTime.textContent = "Steady";
  }

  // Exact STM32 protocol line (literal \n visible for learning)
  const line = formatLine("L", text).replace(/\n$/, "\\n");
  framePreview.textContent = line;

  if (metrics.mode === "empty") {
    simState.textContent = "Cleared";
    simState.className = "pill pill-idle";
  } else {
    simState.textContent = "Running";
    simState.className = "pill pill-running";
  }
}

function updateInputFeedback() {
  const { text, removedCount, truncated } = sanitizeText(textInput.value);
  const len = text.length;

  charCounter.textContent = `${len} / ${MAX_TEXT_LENGTH}`;
  charCounter.className = "char-counter";
  if (len >= MAX_TEXT_LENGTH) {
    charCounter.classList.add("limit");
  } else if (len >= 85) {
    charCounter.classList.add("warn");
  }

  const warnings = [];
  if (removedCount > 0) {
    warnings.push(
      `${removedCount} non-ASCII character(s) (emoji/Urdu wagera) board par nahi ja sakte — Run dabane par hat jayenge.`
    );
  }
  if (truncated) {
    warnings.push(
      `Text ${MAX_TEXT_LENGTH} characters se lamba hai — aakhri hissa cut jayega.`
    );
  }

  if (warnings.length > 0) {
    sanitizeWarn.textContent = warnings.join(" ");
    sanitizeWarn.classList.remove("hidden");
  } else {
    sanitizeWarn.classList.add("hidden");
  }

  const metrics = getDisplayMetrics(text);
  if (metrics.mode === "empty") {
    liveEstimate.textContent = "Preview: Board clear hoga (L:\\n)";
  } else if (metrics.mode === "scroll") {
    liveEstimate.textContent = `Preview: ${metrics.label} • ${metrics.textWidth} px • Min 1 scroll: ${(metrics.minDurationMs / 1000).toFixed(2)} s`;
  } else {
    liveEstimate.textContent = `Preview: ${metrics.label} • ${metrics.textWidth} px`;
  }
}

const simulator = new LedSimulator(ledCanvas, updateActiveUI);

textInput.addEventListener("input", updateInputFeedback);

runBtn.addEventListener("click", () => {
  const { text } = sanitizeText(textInput.value);
  textInput.value = text;
  updateInputFeedback();
  simulator.show(text);
});

stopBtn.addEventListener("click", () => {
  simulator.clear();
});

connectBtn.addEventListener("click", () => {
  showBanner(
    "Bluetooth Connect Step 2 mein add hoga. Abhi aap LED simulator ko bina hardware ke test kar sakte hain!"
  );
});

// Initial load par sample HELLO show karein
updateInputFeedback();
simulator.show(textInput.value);
