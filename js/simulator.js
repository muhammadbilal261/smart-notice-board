import { getGlyphColumns } from "./font5x7.js";
import {
  BOARD_WIDTH,
  BOARD_HEIGHT,
  SCROLL_STEP_MS,
  SCROLL_DIRECTION,
  sanitizeText,
  getDisplayMetrics,
} from "./protocol.js";

export class LedSimulator {
  constructor(canvas, onUpdate = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onUpdate = onUpdate;

    // Offscreen canvas for fast unlit LED background caching
    this.bgCanvas = document.createElement("canvas");
    this.bgCtx = this.bgCanvas.getContext("2d");

    this.displayWidth = 320;
    this.displayHeight = 40;
    this.dpr = 1;

    this.text = "";
    this.metrics = getDisplayMetrics("");
    this.scrollX = 0;

    this.rafId = null;
    this.lastFrameTime = 0;
    this.accumulator = 0;

    this.handleResize = this.handleResize.bind(this);
    this.tick = this.tick.bind(this);

    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      this.resizeObserver = new ResizeObserver(this.handleResize);
      this.resizeObserver.observe(canvas.parentElement);
    }
    window.addEventListener("resize", this.handleResize);

    this.handleResize();
  }

  handleResize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;

    const style = getComputedStyle(parent);
    const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const availableWidth = Math.max(200, Math.floor(parent.clientWidth - padX));

    this.displayWidth = availableWidth;
    this.displayHeight = Math.max(25, Math.round((availableWidth * BOARD_HEIGHT) / BOARD_WIDTH));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.displayWidth * this.dpr);
    this.canvas.height = Math.round(this.displayHeight * this.dpr);
    this.canvas.style.width = `${this.displayWidth}px`;
    this.canvas.style.height = `${this.displayHeight}px`;
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.bgCanvas.width = this.canvas.width;
    this.bgCanvas.height = this.canvas.height;
    this.bgCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.buildBackground();
    this.render();
  }

  buildBackground() {
    const w = this.displayWidth;
    const h = this.displayHeight;
    const cellW = w / BOARD_WIDTH;
    const cellH = h / BOARD_HEIGHT;
    const dotRadius = Math.max(0.55, Math.min(cellW, cellH) * 0.34);

    this.bgCtx.fillStyle = "#080303";
    this.bgCtx.fillRect(0, 0, w, h);

    // Unlit dark-red LED grid (128x16)
    this.bgCtx.fillStyle = "#240909";
    for (let y = 0; y < BOARD_HEIGHT; y++) {
      const cy = (y + 0.5) * cellH;
      for (let x = 0; x < BOARD_WIDTH; x++) {
        const cx = (x + 0.5) * cellW;
        this.bgCtx.beginPath();
        this.bgCtx.arc(cx, cy, dotRadius, 0, Math.PI * 2);
        this.bgCtx.fill();
      }
    }
  }

  show(rawText) {
    const { text } = sanitizeText(rawText);
    this.text = text;
    this.metrics = getDisplayMetrics(text);
    this.stopLoop();

    if (this.metrics.mode === "scroll") {
      this.scrollX =
        SCROLL_DIRECTION === 1 ? -this.metrics.textWidth : BOARD_WIDTH;
      this.lastFrameTime = performance.now();
      this.accumulator = 0;
      this.render();
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.scrollX = 0;
      this.render();
    }

    if (this.onUpdate) {
      this.onUpdate({ text: this.text, metrics: this.metrics });
    }
  }

  clear() {
    this.show("");
  }

  stopLoop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  tick(now) {
    const dt = Math.min(now - this.lastFrameTime, 100);
    this.lastFrameTime = now;
    this.accumulator += dt;

    let moved = false;
    while (this.accumulator >= SCROLL_STEP_MS) {
      this.accumulator -= SCROLL_STEP_MS;
      this.scrollX += SCROLL_DIRECTION;

      if (SCROLL_DIRECTION === 1 && this.scrollX > BOARD_WIDTH) {
        this.scrollX = -this.metrics.textWidth;
      } else if (SCROLL_DIRECTION === -1 && this.scrollX < -this.metrics.textWidth) {
        this.scrollX = BOARD_WIDTH;
      }
      moved = true;
    }

    if (moved) {
      this.render();
    }

    this.rafId = requestAnimationFrame(this.tick);
  }

  render() {
    const w = this.displayWidth;
    const h = this.displayHeight;
    this.ctx.drawImage(this.bgCanvas, 0, 0, w, h);

    if (this.metrics.mode === "empty") return;

    const scale = this.metrics.scale;
    const textWidth = this.metrics.textWidth;
    const glyphHeight = 7 * scale;
    const baseY = Math.floor((BOARD_HEIGHT - glyphHeight) / 2);

    let baseX = 0;
    if (this.metrics.mode === "scroll") {
      baseX = Math.floor(this.scrollX);
    } else {
      baseX = Math.floor((BOARD_WIDTH - textWidth) / 2);
    }

    const cellW = w / BOARD_WIDTH;
    const cellH = h / BOARD_HEIGHT;
    const minCell = Math.min(cellW, cellH);
    const haloRadius = Math.max(0.9, minCell * 0.62);
    const coreRadius = Math.max(0.6, minCell * 0.38);
    const hotRadius = Math.max(0.3, minCell * 0.16);

    const litDots = [];
    const charStep = 6 * scale;

    for (let i = 0; i < this.text.length; i++) {
      const charX = baseX + i * charStep;
      // Skip characters completely off-screen for smooth performance
      if (charX + 5 * scale < 0 || charX >= BOARD_WIDTH) continue;

      const cols = getGlyphColumns(this.text[i]);
      for (let col = 0; col < 5; col++) {
        const colBits = cols[col];
        for (let row = 0; row < 7; row++) {
          if ((colBits & (1 << row)) === 0) continue;

          for (let dx = 0; dx < scale; dx++) {
            const px = charX + col * scale + dx;
            if (px < 0 || px >= BOARD_WIDTH) continue;

            for (let dy = 0; dy < scale; dy++) {
              const py = baseY + row * scale + dy;
              if (py < 0 || py >= BOARD_HEIGHT) continue;
              litDots.push(px, py);
            }
          }
        }
      }
    }

    // Layer 1: soft red glow halo
    this.ctx.fillStyle = "rgba(255, 24, 24, 0.32)";
    for (let i = 0; i < litDots.length; i += 2) {
      const cx = (litDots[i] + 0.5) * cellW;
      const cy = (litDots[i + 1] + 0.5) * cellH;
      this.ctx.beginPath();
      this.ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
      this.ctx.fill();
    }

    // Layer 2: bright red LED body
    this.ctx.fillStyle = "#ff2020";
    for (let i = 0; i < litDots.length; i += 2) {
      const cx = (litDots[i] + 0.5) * cellW;
      const cy = (litDots[i + 1] + 0.5) * cellH;
      this.ctx.beginPath();
      this.ctx.arc(cx, cy, coreRadius, 0, Math.PI * 2);
      this.ctx.fill();
    }

    // Layer 3: tiny hot center like real LEDs
    this.ctx.fillStyle = "#ff9c9c";
    for (let i = 0; i < litDots.length; i += 2) {
      const cx = (litDots[i] + 0.5) * cellW;
      const cy = (litDots[i + 1] + 0.5) * cellH;
      this.ctx.beginPath();
      this.ctx.arc(cx, cy, hotRadius, 0, Math.PI * 2);
      this.ctx.fill();
    }
  }

  destroy() {
    this.stopLoop();
    window.removeEventListener("resize", this.handleResize);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
    }
  }
}
