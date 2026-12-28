export const BOARD_WIDTH = 128;
export const BOARD_HEIGHT = 16;
export const MAX_TEXT_LENGTH = 98;
export const SCROLL_STEP_MS = 25;

// RIGHT TO LEFT scroll (x = 128 se x < -textWidth) taake aasani se parha ja sake.
// Agar kabhi LEFT TO RIGHT karna ho to isay 1 kar dein.
export const SCROLL_DIRECTION = -1;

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
 * Exact board width, scale aur scrolling time calculate karta hai.
 * scale 1 width = 6*n - 1
 * scale 2 width = 12*n - 2
 * scroll time   = (128 + textWidth) * 25 ms
 */
export function getDisplayMetrics(text) {
  const n = text.length;
  if (n === 0) {
    return {
      mode: "empty",
      label: "Empty",
      scale: 0,
      textWidth: 0,
      minDurationMs: 0,
    };
  }

  const widthScale1 = 6 * n - 1;
  const widthScale2 = 12 * n - 2;

  if (widthScale2 <= BOARD_WIDTH) {
    return {
      mode: "scale2",
      label: "Scale 2 (Big, Steady)",
      scale: 2,
      textWidth: widthScale2,
      minDurationMs: 0,
    };
  }

  if (widthScale1 <= BOARD_WIDTH) {
    return {
      mode: "scale1",
      label: "Scale 1 (Small, Steady)",
      scale: 1,
      textWidth: widthScale1,
      minDurationMs: 0,
    };
  }

  const minDurationMs = (BOARD_WIDTH + widthScale2) * SCROLL_STEP_MS;
  return {
    mode: "scroll",
    label: SCROLL_DIRECTION === 1 ? "Big Scroll (L → R)" : "Big Scroll (R → L)",
    scale: 2,
    textWidth: widthScale2,
    minDurationMs,
  };
}

/**
 * Protocol line banata hai: "L:<text>\n" ya "E:<text>\n"
 */
export function formatLine(prefix, text = "") {
  const { text: safeText } = sanitizeText(text);
  return `${prefix}:${safeText}\n`;
}
