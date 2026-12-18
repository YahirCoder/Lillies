(function (global) {
  "use strict";

  const { Math3D, buildPalette } = global.FloraEngine;
  const { rotXMat, rotYMat, rotZMat, matMul, easeInOutSine } = Math3D;

  const LILY_PALETTE = buildPalette({
    // 1: Pétalos principales (rosa lirio)
    1: (s, bright) => {
      const r = Math.min(255, Math.round(120 + s * 115 + bright * 20));
      const g = Math.min(255, Math.round(28 + s * 86 + bright * 46));
      const b = Math.min(255, Math.round(74 + s * 98 + bright * 38));
      return `rgb(${r},${g},${b})`;
    },
    // 2: Garganta / profundidad central (rosa profundo / fucsia)
    2: (s, bright) => {
      const r = Math.min(255, Math.round(88 + s * 124 + bright * 24));
      const g = Math.min(255, Math.round(14 + s * 50 + bright * 34));
      const b = Math.min(255, Math.round(48 + s * 78 + bright * 32));
      return `rgb(${r},${g},${b})`;
    },
    // 3: Estambres y anteras (dorado cálido / crema suave)
    3: (s) => {
      const r = Math.min(255, Math.round(178 + s * 77));
      const g = Math.min(255, Math.round(115 + s * 98));
      const b = Math.min(255, Math.round(82 + s * 86));
      return `rgb(${r},${g},${b})`;
    },
    // 4: Tallos y hojas (verde botánico oscuro)
    4: (s) => {
      const r = Math.round(28 + s * 42);
      const g = Math.round(52 + s * 68);
      const b = Math.round(38 + s * 46);
      return `rgb(${r},${g},${b})`;
    },
  });

  const LILIES = [
    {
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
      ox: -0.58,
      oy: 0.02,
      oz: 0.18,
      scale: 0.98,
      tiltX: 0.48,
      tiltY: 0.35,
      tiltZ: 0.44,
      delay: 0.9,
      phase: 1.9,
    },
    {
      ox: -0.06,
      oy: -0.38,
      oz: 0.32,
      scale: 0.82,
      tiltX: 0.62,
      tiltY: 0.12,
      tiltZ: 0.14,
      delay: 1.7,
      phase: 3.4,
    },
  ];

  function renderSingleLily(engine, cfg, bloom, time, camRot) {
    const { ox, oy, oz, scale, tiltX, tiltY, tiltZ, phase } = cfg;

    const swayZ = Math.sin(time * 0.95 + phase) * 0.045;
    const swayX = Math.cos(time * 0.7 + phase) * 0.03;

    const flowerRot = matMul(
      camRot,
      matMul(
        rotZMat(tiltZ + swayZ),
        matMul(
          rotXMat(tiltX + swayX),
          rotYMat(tiltY + Math.sin(time * 0.4 + phase) * 0.06)
        )
      )
    );

    const baseX = camRot[0] * ox + camRot[1] * oy + camRot[2] * oz;
    const baseY = camRot[3] * ox + camRot[4] * oy + camRot[5] * oz;
    const baseZ = camRot[6] * ox + camRot[7] * oy + camRot[8] * oz;

    const PETALS = 6;
    const N_U = 64;
    const N_V = 26;

    // 1) Pétalos
    for (let p = 0; p < PETALS; p++) {
      const isOuter = p % 2 === 0;
      const petalAngle = (p * Math.PI * 2) / PETALS + (isOuter ? 0 : 0.04);
      const M = matMul(flowerRot, rotYMat(petalAngle));

      const petalLen = (isOuter ? 1.18 : 1.08) * scale;
      const maxHalfW = (isOuter ? 0.34 : 0.38) * scale * (0.68 + 0.32 * bloom);
      const du = 1 / N_U;
      const ds = petalLen * du;

      let cy = 0;
      let cz = (isOuter ? 0.055 : 0.035) * scale;

      for (let i = 0; i <= N_U; i++) {
        const u = i * du;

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

        const profile = Math.pow(Math.sin(u * Math.PI), 0.72) * (1.16 - 0.42 * u);
        const halfW = Math.max(0.004, maxHalfW * profile);

        const throatFactor = 0.52 + 0.58 * Math.pow(u, 0.55);
        const partType = u < 0.24 ? 2 : 1;

        for (let j = 0; j <= N_V; j++) {
          const v = (j / N_V) * 2 - 1;
          const px = v * halfW;

          const ruffle = Math.sin(u * 13 + p) * 0.022 * bloom * v * v;
          const cup = (0.16 * (1 - v * v) - 0.045 * Math.abs(v) + ruffle) * halfW;
          const dCupDv = (-0.32 * v - 0.045 * Math.sign(v) + ruffle * 2) * halfW;

          const py = cy - cup * sinT;
          const pz = cz + cup * cosT;

          const lnx = -dCupDv;
          const lny = -halfW * sinT;
          const lnz = halfW * cosT;

          const wx = baseX + M[0] * px + M[1] * py + M[2] * pz;
          const wy = baseY + M[3] * px + M[4] * py + M[5] * pz;
          const wz = baseZ + M[6] * px + M[7] * py + M[8] * pz;

          const nx = M[0] * lnx + M[1] * lny + M[2] * lnz;
          const ny = M[3] * lnx + M[4] * lny + M[5] * lnz;
          const nz = M[6] * lnx + M[7] * lny + M[8] * lnz;

          const midribGlow = 1.0 + 0.14 * (1 - Math.abs(v));
          engine.plotPoint(wx, wy, wz, nx, ny, nz, partType, throatFactor * midribGlow);
        }
      }
    }

    // 2) Estambres centrales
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
          engine.plotPoint(wx, wy, wz, 0.2, 0.5, 0.85, 3, isAnther ? 1.25 : 0.72);

          if (isAnther) {
            engine.plotPoint(wx + 0.015, wy, wz, 0.3, 0.6, 0.8, 3, 1.2);
            engine.plotPoint(wx - 0.015, wy, wz, -0.3, 0.6, 0.8, 3, 1.15);
          }
        }
      }
    }

    // 3) Tallo curvo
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

        engine.plotPoint(wx, wy, wz, Math.cos(ang), 0.15, Math.sin(ang), 4, 0.58 * (1 - t * 0.35));
      }
    }

    // 4) Hojas lanceoladas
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

          engine.plotPoint(wx, wy, wz, 0.1 * leaf.dir, 0.7, 0.7, 4, 0.52);
        }
      }
    }
  }

  // Ilustración 2D botánica del lirio (silueta interactiva para el almanaque)
  const LILY_SVG_2D = `
    <svg class="flower-svg" viewBox="0 0 220 260" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <radialGradient id="lily-throat" cx="50%" cy="46%" r="55%">
          <stop offset="0%" stop-color="#8b174f" />
          <stop offset="55%" stop-color="#d44d8f" />
          <stop offset="100%" stop-color="#f7a8cc" />
        </radialGradient>
        <linearGradient id="lily-petal-outer" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffd0e6" />
          <stop offset="65%" stop-color="#ea6ba6" />
          <stop offset="100%" stop-color="#9e245c" />
        </linearGradient>
        <linearGradient id="lily-petal-inner" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffe1ef" />
          <stop offset="60%" stop-color="#f280b2" />
          <stop offset="100%" stop-color="#ab2c67" />
        </linearGradient>
        <linearGradient id="lily-stem" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#5d8c68" />
          <stop offset="100%" stop-color="#2c4a35" />
        </linearGradient>
      </defs>

      <!-- Tallo curvo y hojas lanceoladas -->
      <path d="M110 116 C110 156, 102 192, 108 248" stroke="url(#lily-stem)" stroke-width="4.5" stroke-linecap="round" />
      <path d="M107 172 C76 154, 48 164, 34 190 C62 184, 86 184, 107 178 Z" fill="#3a6346" stroke="#6aa078" stroke-width="1.2" />
      <path d="M106 198 C138 178, 166 188, 182 214 C154 208, 128 208, 106 204 Z" fill="#31563c" stroke="#5c906a" stroke-width="1.2" />

      <!-- Pétalos traseros (3 exteriores) -->
      <g class="petal-group petal-outer">
        <path d="M110 104 C90 64, 92 32, 110 14 C128 32, 130 64, 110 104 Z" fill="url(#lily-petal-outer)" stroke="#ffc4df" stroke-width="1.2" />
        <path d="M110 104 C70 96, 42 114, 34 140 C58 144, 84 128, 110 104 Z" fill="url(#lily-petal-outer)" stroke="#ffc4df" stroke-width="1.2" />
        <path d="M110 104 C150 96, 178 114, 186 140 C162 144, 136 128, 110 104 Z" fill="url(#lily-petal-outer)" stroke="#ffc4df" stroke-width="1.2" />
      </g>

      <!-- Pétalos frontales (3 interiores) -->
      <g class="petal-group petal-inner">
        <path d="M110 104 C76 80, 48 64, 38 42 C66 44, 90 66, 110 104 Z" fill="url(#lily-petal-inner)" stroke="#ffe0ee" stroke-width="1.3" />
        <path d="M110 104 C144 80, 172 64, 182 42 C154 44, 130 66, 110 104 Z" fill="url(#lily-petal-inner)" stroke="#ffe0ee" stroke-width="1.3" />
        <path d="M110 104 C92 132, 92 158, 110 176 C128 158, 128 132, 110 104 Z" fill="url(#lily-petal-inner)" stroke="#ffe0ee" stroke-width="1.3" />
      </g>

      <!-- Nervaduras centrales sutiles -->
      <g stroke="#ffd9ea" stroke-opacity="0.45" stroke-width="1" stroke-linecap="round">
        <path d="M110 100 Q110 62 110 26" />
        <path d="M107 101 Q76 74 48 50" />
        <path d="M113 101 Q144 74 172 50" />
        <path d="M106 105 Q74 120 46 134" />
        <path d="M114 105 Q146 120 174 134" />
        <path d="M110 108 Q110 138 110 164" />
      </g>

      <!-- Garganta central -->
      <circle cx="110" cy="103" r="14" fill="url(#lily-throat)" opacity="0.88" />

      <!-- Estambres y anteras doradas -->
      <g stroke="#f6cf9d" stroke-width="1.5" stroke-linecap="round">
        <path d="M110 102 Q96 80 86 64" />
        <path d="M110 102 Q110 74 110 56" />
        <path d="M110 102 Q124 80 134 64" />
        <path d="M110 102 Q90 98 76 96" />
        <path d="M110 102 Q130 98 144 96" />
        <path d="M110 102 Q104 118 100 128" />
      </g>
      <g fill="#ffdfaa">
        <ellipse cx="85" cy="63" rx="4.2" ry="2.2" transform="rotate(-32 85 63)" />
        <ellipse cx="110" cy="54" rx="4.2" ry="2.2" />
        <ellipse cx="135" cy="63" rx="4.2" ry="2.2" transform="rotate(32 135 63)" />
        <ellipse cx="75" cy="96" rx="4" ry="2.1" transform="rotate(-10 75 96)" />
        <ellipse cx="145" cy="96" rx="4" ry="2.1" transform="rotate(10 145 96)" />
        <ellipse cx="99" cy="129" rx="3.8" ry="2" transform="rotate(65 99 129)" />
      </g>
    </svg>
  `;

  global.FloraRegistry.register({
    id: "lilies",
    code: "01",
    name: "Lirios",
    latinName: "Lilium orientalis",
    subtitle: "Ramo de tres tallos · apertura escalonada",
    dedication: "Lirios para mi Delirio.",
    dedicationDelay: 6.2,
    accentColor: "#f280b2",
    glowColor: "rgba(242, 128, 178, 0.22)",
    palette: LILY_PALETTE,
    svg2D: LILY_SVG_2D,

    render3D(engine, elapsed, camRot) {
      for (const lily of LILIES) {
        const localT = Math.max(0, elapsed - lily.delay);
        const rawBloom = Math.min(1, localT / 6.8);
        const eased = easeInOutSine(rawBloom);
        const breathe = rawBloom >= 1 ? Math.sin(elapsed * 0.9 + lily.phase) * 0.025 : 0;
        const bloom = Math.max(0, Math.min(1.06, eased + breathe));

        renderSingleLily(engine, lily, bloom, elapsed, camRot);
      }
    },
  });
})(window);
