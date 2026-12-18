(function (global) {
  "use strict";

  const RAMP = " .:-=+*#%@";
  const RAMP_LEN = RAMP.length;

  const DEFAULT_COLS = 164;
  const DEFAULT_ROWS = 78;

  const CAM_DIST = 4.6;
  const CHAR_ASPECT = 0.58;
  const SHADE_STEPS = 32;

  const L1 = { x: -0.32, y: 0.58, z: 0.75 };
  const L2 = { x: 0.55, y: -0.2, z: 0.81 };

  const Math3D = {
    rotXMat(a) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      return [1, 0, 0, 0, c, -s, 0, s, c];
    },

    rotYMat(a) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      return [c, 0, s, 0, 1, 0, -s, 0, c];
    },

    rotZMat(a) {
      const c = Math.cos(a);
      const s = Math.sin(a);
      return [c, -s, 0, s, c, 0, 0, 0, 1];
    },

    matMul(A, B) {
      return [
        A[0] * B[0] + A[1] * B[3] + A[2] * B[6],
        A[0] * B[1] + A[1] * B[4] + A[2] * B[7],
        A[0] * B[2] + A[1] * B[5] + A[2] * B[8],

        A[3] * B[0] + A[4] * B[3] + A[5] * B[6],
        A[3] * B[1] + A[4] * B[4] + A[5] * B[7],
        A[3] * B[2] + A[4] * B[5] + A[5] * B[8],

        A[6] * B[0] + A[7] * B[3] + A[8] * B[6],
        A[6] * B[1] + A[7] * B[4] + A[8] * B[7],
        A[6] * B[2] + A[7] * B[5] + A[8] * B[8],
      ];
    },

    easeInOutSine(x) {
      return -(Math.cos(Math.PI * x) - 1) / 2;
    },
  };

  function buildPalette(colorMap) {
    const palette = {};
    for (const partKey of Object.keys(colorMap)) {
      const steps = [];
      const fn = colorMap[partKey];
      for (let i = 0; i < SHADE_STEPS; i++) {
        const s = i / (SHADE_STEPS - 1);
        const bright = Math.pow(s, 1.35);
        steps.push(fn(s, bright));
      }
      palette[partKey] = steps;
    }
    return palette;
  }

  class AsciiEngine {
    constructor(canvas, options = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext("2d");
      this.onFrame = options.onFrame || null;

      this.cols = options.cols || DEFAULT_COLS;
      this.rows = options.rows || DEFAULT_ROWS;
      this.totalCells = this.cols * this.rows;
      this.boxWidth = options.width || null;
      this.boxHeight = options.height || null;
      this.interactive = options.interactive !== false;

      this.zBuf = new Float32Array(this.totalCells);
      this.charBuf = new Uint8Array(this.totalCells);
      this.shadeBuf = new Uint8Array(this.totalCells);
      this.typeBuf = new Uint8Array(this.totalCells);

      this.cellW = 7;
      this.cellH = 12;
      this.fontSize = 11;

      this.targetYaw = 0;
      this.targetPitch = 0;
      this.currYaw = 0;
      this.currPitch = 0;

      this.activeFlower = null;
      this.activePalette = null;
      this.startTime = 0;
      this.rafId = null;
      this.isRunning = false;

      this._loop = this._renderFrame.bind(this);

      if (this.interactive) {
        this._handleResize = this.resize.bind(this);
        this._handlePointerMove = this._onPointerMove.bind(this);
        window.addEventListener("resize", this._handleResize);
        window.addEventListener("pointermove", this._handlePointerMove);
      }

      this.resize();
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const availW = this.boxWidth || window.innerWidth * 0.96;
      const availH = this.boxHeight || window.innerHeight * 0.88;

      this.cellW = Math.min(availW / this.cols, (availH / this.rows) * CHAR_ASPECT);
      this.cellH = this.cellW / CHAR_ASPECT;
      this.fontSize = Math.max(4.5, this.cellH * 0.96);

      const cssW = Math.floor(this.cols * this.cellW);
      const cssH = Math.floor(this.rows * this.cellH);

      this.canvas.style.width = `${cssW}px`;
      this.canvas.style.height = `${cssH}px`;
      this.canvas.width = Math.floor(cssW * dpr);
      this.canvas.height = Math.floor(cssH * dpr);

      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx.font = `600 ${this.fontSize}px "Courier New", Consolas, monospace`;
      this.ctx.textBaseline = "top";
    }

    _onPointerMove(e) {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;
      this.targetYaw = nx * 0.22;
      this.targetPitch = ny * 0.14;
    }

    setFlower(flower) {
      this.activeFlower = flower;
      this.activePalette = flower.palette;
      this.currYaw = 0;
      this.currPitch = 0;
      this.targetYaw = 0;
      this.targetPitch = 0;
      this.replay();
    }

    replay() {
      this.startTime = performance.now();
    }

    start(initialElapsed = 0) {
      if (this.isRunning) return;
      this.isRunning = true;
      this.resize();
      this.startTime = performance.now() - initialElapsed * 1000;
      this.rafId = requestAnimationFrame(this._loop);
    }

    stop(clear = true) {
      this.isRunning = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (clear) {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    renderStatic(elapsed = 8.5) {
      if (!this.activeFlower) return;
      this.resize();
      const camRot = Math3D.matMul(
        Math3D.rotXMat(0.02),
        Math3D.rotYMat(0.04)
      );
      this._drawScene(elapsed, camRot);
    }

    plotPoint(wx, wy, wz, nx, ny, nz, partType, accent = 1.0) {
      const depth = CAM_DIST - wz;
      if (depth <= 0.5) return;

      const invZ = 1 / depth;
      const fov = this.cols * 1.18;
      const gx = Math.round(this.cols * 0.5 + wx * fov * invZ);
      const gy = Math.round(this.rows * 0.52 - wy * fov * CHAR_ASPECT * invZ);

      if (gx < 0 || gx >= this.cols || gy < 0 || gy >= this.rows) return;

      const idx = gy * this.cols + gx;
      if (invZ <= this.zBuf[idx]) return;

      this.zBuf[idx] = invZ;

      const nLen = Math.hypot(nx, ny, nz) || 1;
      const unx = nx / nLen;
      const uny = ny / nLen;
      const unz = nz / nLen;

      const d1 = Math.abs(unx * L1.x + uny * L1.y + unz * L1.z);
      const d2 = Math.max(0, unx * L2.x + uny * L2.y + unz * L2.z);

      const depthFade = Math.max(0.55, Math.min(1.15, (invZ * CAM_DIST) ** 1.2));
      const rawShade = (0.14 + d1 * 0.74 + d2 * 0.24) * accent * depthFade;
      const shade = Math.max(0.06, Math.min(1, rawShade));

      this.charBuf[idx] = Math.min(RAMP_LEN - 1, Math.floor(shade * (RAMP_LEN - 1)));
      this.shadeBuf[idx] = Math.min(SHADE_STEPS - 1, Math.floor(shade * (SHADE_STEPS - 1)));
      this.typeBuf[idx] = partType;
    }

    _drawScene(elapsed, camRot) {
      this.zBuf.fill(0);
      this.charBuf.fill(0);

      if (this.activeFlower) {
        this.activeFlower.render3D(this, elapsed, camRot);
        if (this.onFrame) {
          this.onFrame(elapsed, this.activeFlower);
        }
      }

      const { ctx, canvas, charBuf, typeBuf, shadeBuf, activePalette, cellW, cellH, cols, rows } = this;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!activePalette) return;

      let lastColor = "";
      for (let y = 0; y < rows; y++) {
        const py = y * cellH;
        const rowOffset = y * cols;

        for (let x = 0; x < cols; x++) {
          const idx = rowOffset + x;
          const cIdx = charBuf[idx];
          if (cIdx === 0) continue;

          const partPalette = activePalette[typeBuf[idx]] || activePalette[1];
          const color = partPalette[shadeBuf[idx]];
          if (color !== lastColor) {
            ctx.fillStyle = color;
            lastColor = color;
          }
          ctx.fillText(RAMP[cIdx], x * cellW, py);
        }
      }
    }

    _renderFrame(now) {
      if (!this.isRunning) return;

      const elapsed = (now - this.startTime) / 1000;

      this.currYaw += (this.targetYaw - this.currYaw) * 0.06;
      this.currPitch += (this.targetPitch - this.currPitch) * 0.06;

      const camRot = Math3D.matMul(
        Math3D.rotXMat(this.currPitch + Math.sin(elapsed * 0.35) * 0.03),
        Math3D.rotYMat(this.currYaw + Math.sin(elapsed * 0.28) * 0.07)
      );

      this._drawScene(elapsed, camRot);
      this.rafId = requestAnimationFrame(this._loop);
    }
  }

  global.FloraEngine = {
    AsciiEngine,
    Math3D,
    buildPalette,
  };
})(window);
