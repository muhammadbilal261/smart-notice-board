export const BOARD_WIDTH = 128;
export const BOARD_HEIGHT = 16;
export const MAX_TEXT_LENGTH = 98;
export const SCROLL_STEP_MS = 25;
export const BLINK_INTERVAL_MS = 1000;

// Default direction: -1 = Right -> Left ("R"), 1 = Left -> Right ("L")
export const SCROLL_DIRECTION = -1;

export const DEFAULT_DISPLAY_OPTIONS = {
  direction: "R",
  blink: false,
  forceScroll: false,
};

/**
 * Sirf printable English ASCII (32..126) allow karta hai aur max 98 chars tak trim karta hai.
 */
export function sanitizeText(raw) {
  const input = typeof raw === "string" ? raw : String(raw ?? "");
  let cleaned = "";
  let removedCount = 0;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const code = ch.charCodeAt(0);

    if (ch === "\n" || ch === "\r" || ch === "\t") {
      cleaned += " ";
    } else if (code >= 32 && code <= 126) {
      cleaned += ch;
    } else {
      removedCount++;
    }
  }

  let truncated = false;
  if (cleaned.length > MAX_TEXT_LENGTH) {
    cleaned = cleaned.slice(0, MAX_TEXT_LENGTH);
    truncated = true;
  }

  return {
    text: cleaned,
    removedCount,
    truncated,
  };
}

/**
 * Display options ko safe format mein normalize karta hai.
 */
export function normalizeDisplayOptions(options = {}) {
  const dirRaw = String(options?.direction ?? DEFAULT_DISPLAY_OPTIONS.direction)
    .trim()
    .toUpperCase();

  return {
    direction: dirRaw === "L" ? "L" : "R",
    blink: Boolean(options?.blink),
    forceScroll: Boolean(options?.forceScroll),
  };
}

/**
 * Exact board width, scale, blink aur scrolling time calculate karta hai.
 * scale 1 width = 6*n - 1
 * scale 2 width = 12*n - 2
 * scroll time   = (128 + textWidth) * 25 ms
 */
export function getDisplayMetrics(text, options = {}) {
  const cfg = normalizeDisplayOptions(options);
  const n = text.length;
  const dirArrow = cfg.direction === "L" ? "L → R" : "R → L";

  if (n === 0) {
    return {
      mode: "empty",
      label: "Empty",
      scale: 0,
      textWidth: 0,
      minDurationMs: 0,
      direction: cfg.direction,
      blink: cfg.blink,
      forceScroll: cfg.forceScroll,
    };
  }

  const widthScale1 = 6 * n - 1;
  const widthScale2 = 12 * n - 2;
  const blinkSuffix = cfg.blink ? ", 1s Blink" : "";

  if (cfg.forceScroll) {
    const minDurationMs = (BOARD_WIDTH + widthScale2) * SCROLL_STEP_MS;
    return {
      mode: "scroll",
      label: `Scroll (${dirArrow}${blinkSuffix})`,
      scale: 2,
      textWidth: widthScale2,
      minDurationMs,
      direction: cfg.direction,
      blink: cfg.blink,
      forceScroll: true,
    };
  }

  if (widthScale2 <= BOARD_WIDTH) {
    return {
      mode: "scale2",
      label: `Scale 2 (Big${cfg.blink ? ", 1s Blink" : ", Steady"})`,
      scale: 2,
      textWidth: widthScale2,
      minDurationMs: 0,
      direction: cfg.direction,
      blink: cfg.blink,
      forceScroll: false,
    };
  }

  if (widthScale1 <= BOARD_WIDTH) {
    return {
      mode: "scale1",
      label: `Scale 1 (Small${cfg.blink ? ", 1s Blink" : ", Steady"})`,
      scale: 1,
      textWidth: widthScale1,
      minDurationMs: 0,
      direction: cfg.direction,
      blink: cfg.blink,
      forceScroll: false,
    };
  }

  const minDurationMs = (BOARD_WIDTH + widthScale2) * SCROLL_STEP_MS;
  return {
    mode: "scroll",
    label: `Scroll (${dirArrow}${blinkSuffix})`,
    scale: 2,
    textWidth: widthScale2,
    minDurationMs,
    direction: cfg.direction,
    blink: cfg.blink,
    forceScroll: false,
  };
}

/**
 * Text protocol line banata hai: "L:<text>\n" ya "E:<text>\n"
 */
export function formatLine(prefix, text = "") {
  const { text: safeText } = sanitizeText(text);
  return `${prefix}:${safeText}\n`;
}

/**
 * Settings protocol line banata hai: "M:<L|R>,<0|1>,<0|1>\n"
 * direction (L = Left->Right, R = Right->Left), blink (0/1), forceScroll (0/1)
 */
export function formatModeLine(options = {}) {
  const cfg = normalizeDisplayOptions(options);
  return `M:${cfg.direction},${cfg.blink ? 1 : 0},${cfg.forceScroll ? 1 : 0}\n`;
}
