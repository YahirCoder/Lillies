const canvas = document.getElementById("ascii-canvas");
const ctx = canvas.getContext("2d");
const dedication = document.getElementById("dedication");

// Rampa de densidad ASCII (de sombra a luz intensa)
const RAMP = " .:-=+*#%@";
const RAMP_LEN = RAMP.length;

// Resolución de la rejilla ASCII (alta densidad para un acabado detallado)
const COLS = 164;
const ROWS = 78;
const TOTAL_CELLS = COLS * ROWS;

const CAM_DIST = 4.6;
const CHAR_ASPECT = 0.58; // Relación ancho/alto típica de fuente monoespaciada

// Buffers reutilizables (evitan garbage collection por cuadro)
const zBuf = new Float32Array(TOTAL_CELLS);
const charBuf = new Uint8Array(TOTAL_CELLS);
const shadeBuf = new Uint8Array(TOTAL_CELLS);
const typeBuf = new Uint8Array(TOTAL_CELLS); // 1: pétalo, 2: garganta, 3: estambre, 4: tallo/hoja

// Paleta precalculada (32 niveles de brillo por cada tipo de parte)
const SHADE_STEPS = 32;
const PALETTE = {
  1: [], // Pétalos: rosa polvoriento -> perla/blanco brillante
  2: [], // Base/interior del pétalo: tono vino/rosa más profundo
  3: [], // Estambres: blanco cálido / crema
  4: [], // Tallos y hojas: gris violáceo / oliva muy tenue
};

function initPalettes() {
  for (let i = 0; i < SHADE_STEPS; i++) {
    const s = i / (SHADE_STEPS - 1);
    const bright = Math.pow(s, 1.35);

    // Pétalos principales
    const pr = Math.round(92 + s * 135 + bright * 28);
    const pg = Math.round(58 + s * 130 + bright * 58);
    const pb = Math.round(68 + s * 126 + bright * 54);
    PALETTE[1].push(`rgb(${Math.min(255, pr)},${Math.min(255, pg)},${Math.min(255, pb)})`);

    // Garganta / profundidad central
    const tr = Math.round(68 + s * 125 + bright * 30);
    const tg = Math.round(38 + s * 95 + bright * 45);
    const tb = Math.round(48 + s * 98 + bright * 44);
    PALETTE[2].push(`rgb(${Math.min(255, tr)},${Math.min(255, tg)},${Math.min(255, tb)})`);

    // Estambres y anteras
    const sr = Math.round(145 + s * 110);
    const sg = Math.round(115 + s * 120);
    const sb = Math.round(110 + s * 105);
    PALETTE[3].push(`rgb(${Math.min(255, sr)},${Math.min(255, sg)},${Math.min(255, sb)})`);

    // Tallos y hojas oscuros (atmosféricos)
    const lr = Math.round(40 + s * 56);
    const lg = Math.round(38 + s * 58);
    const lb = Math.round(44 + s * 54);
    PALETTE[4].push(`rgb(${lr},${lg},${lb})`);
  }
}

initPalettes();

// Dimensionado responsivo con soporte Retina/HiDPI
let cellW = 7;
let cellH = 12;
let fontSize = 11;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const availW = window.innerWidth * 0.96;
  const availH = window.innerHeight * 0.9;

  cellW = Math.min(availW / COLS, (availH / ROWS) * CHAR_ASPECT);
  cellH = cellW / CHAR_ASPECT;
  fontSize = Math.max(5.5, cellH * 0.96);

  const cssW = Math.floor(COLS * cellW);
  const cssH = Math.floor(ROWS * cellH);

  canvas.style.width = `${cssW}px`;
  canvas.style.height = `${cssH}px`;
  canvas.width = Math.floor(cssW * dpr);
  canvas.height = Math.floor(cssH * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = `600 ${fontSize}px "Courier New", Consolas, monospace`;
  ctx.textBaseline = "top";
}

window.addEventListener("resize", resize);
resize();

// Utilidades de matrices 3x3
function rotXMat(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

function rotYMat(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

function rotZMat(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
}

function matMul(A, B) {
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
}

// Luz direccional principal (arriba-frente-izquierda) + luz de relleno sutil
const L1 = { x: -0.32, y: 0.58, z: 0.75 };
const L2 = { x: 0.55, y: -0.2, z: 0.81 };

function plotPoint(wx, wy, wz, nx, ny, nz, partType, accent = 1.0) {
  const depth = CAM_DIST - wz;
  if (depth <= 0.5) return;

  const invZ = 1 / depth;
  const fov = COLS * 1.18;
  const gx = Math.round(COLS * 0.5 + wx * fov * invZ);
  const gy = Math.round(ROWS * 0.52 - wy * fov * CHAR_ASPECT * invZ);

  if (gx < 0 || gx >= COLS || gy < 0 || gy >= ROWS) return;

  const idx = gy * COLS + gx;
  if (invZ <= zBuf[idx]) return;

  zBuf[idx] = invZ;

  // Iluminación de doble cara para que tanto el interior como el revés del pétalo sombreen bien
  const nLen = Math.hypot(nx, ny, nz) || 1;
  const unx = nx / nLen;
  const uny = ny / nLen;
  const unz = nz / nLen;

  const d1 = Math.abs(unx * L1.x + uny * L1.y + unz * L1.z);
  const d2 = Math.max(0, unx * L2.x + uny * L2.y + unz * L2.z);

  // Atenuación suave por profundidad
  const depthFade = Math.max(0.55, Math.min(1.15, (invZ * CAM_DIST) ** 1.2));
  const rawShade = (0.14 + d1 * 0.74 + d2 * 0.24) * accent * depthFade;
  const shade = Math.max(0.06, Math.min(1, rawShade));

  charBuf[idx] = Math.min(RAMP_LEN - 1, Math.floor(shade * (RAMP_LEN - 1)));
  shadeBuf[idx] = Math.min(SHADE_STEPS - 1, Math.floor(shade * (SHADE_STEPS - 1)));
  typeBuf[idx] = partType;
}

// Renderiza un lirio completo (6 tépalos + estambres + pistilo + tallo + hojas)
function renderLily(cfg, bloom, time, camRot) {
  const { ox, oy, oz, scale, tiltX, tiltY, tiltZ, phase } = cfg;

  // Balanceo suave con brisa
  const swayZ = Math.sin(time * 0.95 + phase) * 0.045;
  const swayX = Math.cos(time * 0.7 + phase) * 0.03;

  // Matriz de orientación global de la flor
  const flowerRot = matMul(
    camRot,
    matMul(
      rotZMat(tiltZ + swayZ),
      matMul(rotXMat(tiltX + swayX), rotYMat(tiltY + Math.sin(time * 0.4 + phase) * 0.06))
    )
  );

  // Posición base rotada por cámara
  const baseX = camRot[0] * ox + camRot[1] * oy + camRot[2] * oz;
  const baseY = camRot[3] * ox + camRot[4] * oy + camRot[5] * oz;
  const baseZ = camRot[6] * ox + camRot[7] * oy + camRot[8] * oz;

  const PETALS = 6;
  const N_U = 64;
  const N_V = 26;

  // 1) Pétalos (3 exteriores + 3 interiores alternados)
  for (let p = 0; p < PETALS; p++) {
    const isOuter = p % 2 === 0;
    const petalAngle = (p * Math.PI * 2) / PETALS + (isOuter ? 0 : 0.04);
    const M = matMul(flowerRot, rotYMat(petalAngle));

    const petalLen = (isOuter ? 1.18 : 1.08) * scale;
    const maxHalfW = (isOuter ? 0.34 : 0.38) * scale * (0.68 + 0.32 * bloom);
    const du = 1 / N_U;
    const ds = petalLen * du;

    // Curva del eje central del pétalo por integración de tangente
    let cy = 0;
    let cz = (isOuter ? 0.055 : 0.035) * scale;

    for (let i = 0; i <= N_U; i++) {
      const u = i * du;

      // Ángulo cerrado (capullo puntiagudo) vs abierto (trompeta con puntas recurvadas)
      const thetaClosed = 0.44 - 0.92 * u;
      const thetaOpen =
        (isOuter ? 0.48 : 0.35) +
        (isOuter ? 1.78 : 1.44) * Math.pow(u, 1.22);

      const theta = thetaClosed + (thetaOpen - thetaClosed) * bloom;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      if (i > 0) {
        cy += cosT * ds;
        cz += sinT * ds;
      }

      // Perfil botánico del pétalo de lirio (ancho en el tercio medio, punta fina)
      const profile = Math.pow(Math.sin(u * Math.PI), 0.72) * (1.16 - 0.42 * u);
      const halfW = Math.max(0.004, maxHalfW * profile);

      // Sombreado ligeramente más profundo hacia la garganta de la flor
      const throatFactor = 0.52 + 0.58 * Math.pow(u, 0.55);
      const partType = u < 0.24 ? 2 : 1;

      for (let j = 0; j <= N_V; j++) {
        const v = (j / N_V) * 2 - 1; // -1 a 1
        const px = v * halfW;

        // Curvatura transversal + nervadura central sutil + onda delicada en bordes
        const ruffle = Math.sin(u * 13 + p) * 0.022 * bloom * v * v;
        const cup = (0.16 * (1 - v * v) - 0.045 * Math.abs(v) + ruffle) * halfW;

        // Derivada respecto a v para obtener normal 3D real
        const dCupDv = (-0.32 * v - 0.045 * Math.sign(v) + ruffle * 2) * halfW;

        const py = cy - cup * sinT;
        const pz = cz + cup * cosT;

        // Normal local aproximada (dP/dv × tangente)
        const lnx = -dCupDv;
        const lny = -halfW * sinT;
        const lnz = halfW * cosT;

        // Transformación a espacio mundo
        const wx = baseX + M[0] * px + M[1] * py + M[2] * pz;
        const wy = baseY + M[3] * px + M[4] * py + M[5] * pz;
        const wz = baseZ + M[6] * px + M[7] * py + M[8] * pz;

        const nx = M[0] * lnx + M[1] * lny + M[2] * lnz;
        const ny = M[3] * lnx + M[4] * lny + M[5] * lnz;
        const nz = M[6] * lnx + M[7] * lny + M[8] * lnz;

        // Realce sutil cerca de la nervadura central
        const midribGlow = 1.0 + 0.14 * (1 - Math.abs(v));
        plotPoint(wx, wy, wz, nx, ny, nz, partType, throatFactor * midribGlow);
      }
    }
  }

  // 2) Estambres centrales (visibles conforme la flor se abre)
  if (bloom > 0.12) {
    const stamenCount = 6;
    const sLen = 0.72 * scale * (0.35 + 0.65 * bloom);

    for (let s = 0; s < stamenCount; s++) {
      const ang = (s * Math.PI * 2) / stamenCount + 0.52;
      const M = matMul(flowerRot, rotYMat(ang));

      for (let i = 0; i <= 24; i++) {
        const u = i / 24;
        const bend = u * u * 0.28 * bloom;
        const px = 0;
        const py = u * sLen;
        const pz = (0.04 + bend) * scale;

        const wx = baseX + M[0] * px + M[1] * py + M[2] * pz;
        const wy = baseY + M[3] * px + M[4] * py + M[5] * pz;
        const wz = baseZ + M[6] * px + M[7] * py + M[8] * pz;

        const isAnther = u > 0.86;
        plotPoint(wx, wy, wz, 0.2, 0.5, 0.85, 3, isAnther ? 1.25 : 0.72);

        // Antera ligeramente más gruesa en la punta
        if (isAnther) {
          plotPoint(wx + 0.015, wy, wz, 0.3, 0.6, 0.8, 3, 1.2);
          plotPoint(wx - 0.015, wy, wz, -0.3, 0.6, 0.8, 3, 1.15);
        }
      }
    }
  }

  // 3) Tallo curvo conectado desde la base de la flor hacia el fondo
  const stemEnd = {
    x: ox * 0.28,
    y: -1.85,
    z: oz - 0.12,
  };
  const ctrl = {
    x: ox * 0.82 + swayZ * 0.35,
    y: oy - 0.85,
    z: oz - 0.05,
  };

  for (let i = 0; i <= 54; i++) {
    const t = i / 54;
    const inv = 1 - t;
    const sx = inv * inv * ox + 2 * inv * t * ctrl.x + t * t * stemEnd.x;
    const sy = inv * inv * oy + 2 * inv * t * ctrl.y + t * t * stemEnd.y;
    const sz = inv * inv * oz + 2 * inv * t * ctrl.z + t * t * stemEnd.z;

    const r = 0.036 * scale;
    for (let a = 0; a < 6; a++) {
      const ang = (a * Math.PI * 2) / 6;
      const px = sx + Math.cos(ang) * r;
      const py = sy;
      const pz = sz + Math.sin(ang) * r;

      const wx = camRot[0] * px + camRot[1] * py + camRot[2] * pz;
      const wy = camRot[3] * px + camRot[4] * py + camRot[5] * pz;
      const wz = camRot[6] * px + camRot[7] * py + camRot[8] * pz;

      plotPoint(wx, wy, wz, Math.cos(ang), 0.15, Math.sin(ang), 4, 0.58 * (1 - t * 0.35));
    }
  }

  // 4) Hojas lanceoladas saliendo del tallo
  const leafConfigs = [
    { tPos: 0.34, dir: 1, len: 0.72 * scale },
    { tPos: 0.56, dir: -1, len: 0.66 * scale },
  ];

  for (const leaf of leafConfigs) {
    const t = leaf.tPos;
    const inv = 1 - t;
    const lx0 = inv * inv * ox + 2 * inv * t * ctrl.x + t * t * stemEnd.x;
    const ly0 = inv * inv * oy + 2 * inv * t * ctrl.y + t * t * stemEnd.y;
    const lz0 = inv * inv * oz + 2 * inv * t * ctrl.z + t * t * stemEnd.z;

    for (let i = 0; i <= 26; i++) {
      const u = i / 26;
      const width = Math.sin(u * Math.PI) * 0.11 * scale;
      const archX = leaf.dir * u * leaf.len * 0.85;
      const archY = Math.sin(u * 2.1) * 0.24 * scale - u * u * 0.18 * scale;
      const archZ = u * 0.16 * scale;

      for (let v = -1; v <= 1; v += 0.35) {
        const px = lx0 + archX;
        const py = ly0 + archY + v * width * 0.5;
        const pz = lz0 + archZ + v * width;

        const wx = camRot[0] * px + camRot[1] * py + camRot[2] * pz;
        const wy = camRot[3] * px + camRot[4] * py + camRot[5] * pz;
        const wz = camRot[6] * px + camRot[7] * py + camRot[8] * pz;

        plotPoint(wx, wy, wz, 0.1 * leaf.dir, 0.7, 0.7, 4, 0.52);
      }
    }
  }
}

// Composición del ramo (3 lirios inspirados en la disposición de las imágenes)
const LILIES = [
  {
    // Lirio principal superior derecho
    ox: 0.44,
    oy: 0.22,
    oz: 0.04,
    scale: 1.08,
    tiltX: 0.44,
    tiltY: -0.25,
    tiltZ: -0.24,
    delay: 0.0,
    phase: 0.0,
  },
  {
    // Lirio izquierdo inclinado
    ox: -0.58,
    oy: 0.02,
    oz: 0.18,
    scale: 0.98,
    tiltX: 0.48,
    tiltY: 0.35,
    tiltZ: 0.44,
    delay: 0.6,
    phase: 1.9,
  },
  {
    // Tercer lirio frontal inferior para volumen
    ox: -0.06,
    oy: -0.38,
    oz: 0.32,
    scale: 0.82,
    tiltX: 0.62,
    tiltY: 0.12,
    tiltZ: 0.14,
    delay: 1.15,
    phase: 3.4,
  },
];

// Parallax suave con mouse o touch
let targetYaw = 0;
let targetPitch = 0;
let currYaw = 0;
let currPitch = 0;

window.addEventListener("pointermove", (e) => {
  const nx = (e.clientX / window.innerWidth) * 2 - 1;
  const ny = (e.clientY / window.innerHeight) * 2 - 1;
  targetYaw = nx * 0.22;
  targetPitch = ny * 0.14;
});

// Clic / toque para reiniciar el florecimiento desde el capullo
let startTime = performance.now();
window.addEventListener("click", () => {
  startTime = performance.now();
  dedication.classList.remove("visible");
});

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function render(now) {
  const elapsed = (now - startTime) / 1000;

  // Suavizado del parallax
  currYaw += (targetYaw - currYaw) * 0.06;
  currPitch += (targetPitch - currPitch) * 0.06;

  // Rotación ambiental muy sutil + parallax
  const camRot = matMul(
    rotXMat(currPitch + Math.sin(elapsed * 0.35) * 0.03),
    rotYMat(currYaw + Math.sin(elapsed * 0.28) * 0.07)
  );

  // Limpiar buffers
  zBuf.fill(0);
  charBuf.fill(0);

  // Dibujar cada lirio con apertura progresiva escalonada
  for (const lily of LILIES) {
    const localT = Math.max(0, elapsed - lily.delay);
    const rawBloom = Math.min(1, localT / 5.2);
    const eased = easeOutCubic(rawBloom);
    // Respiración ligera una vez abierto
    const breathe = rawBloom >= 1 ? Math.sin(elapsed * 1.1 + lily.phase) * 0.025 : 0;
    const bloom = Math.max(0, Math.min(1.06, eased + breathe));

    renderLily(lily, bloom, elapsed, camRot);
  }

  if (elapsed > 5.0) {
    dedication.classList.add("visible");
  }

  // Pintado en canvas agrupando cambios de color para máximo rendimiento
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  let lastColor = "";
  for (let y = 0; y < ROWS; y++) {
    const py = y * cellH;
    const rowOffset = y * COLS;

    for (let x = 0; x < COLS; x++) {
      const idx = rowOffset + x;
      const cIdx = charBuf[idx];
      if (cIdx === 0) continue;

      const color = PALETTE[typeBuf[idx]][shadeBuf[idx]];
      if (color !== lastColor) {
        ctx.fillStyle = color;
        lastColor = color;
      }
      ctx.fillText(RAMP[cIdx], x * cellW, py);
    }
  }

  requestAnimationFrame(render);
}

requestAnimationFrame(render);