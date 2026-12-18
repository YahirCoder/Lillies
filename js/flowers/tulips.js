(function (global) {
  "use strict";

  const { Math3D, buildPalette } = global.FloraEngine;
  const { rotXMat, rotYMat, rotZMat, matMul, easeInOutSine } = Math3D;

  const TULIP_PALETTE = buildPalette({
    // 1: Pétalos principales (carmesí / rojo coral aterciopelado)
    1: (s, bright) => {
      const r = Math.min(255, Math.round(135 + s * 102 + bright * 22));
      const g = Math.min(255, Math.round(20 + s * 58 + bright * 42));
      const b = Math.min(255, Math.round(38 + s * 48 + bright * 34));
      return `rgb(${r},${g},${b})`;
    },
    // 2: Base del cáliz (ámbar dorado cálido en el fondo de la copa)
    2: (s, bright) => {
      const r = Math.min(255, Math.round(156 + s * 86 + bright * 18));
      const g = Math.min(255, Math.round(78 + s * 106 + bright * 32));
      const b = Math.min(255, Math.round(18 + s * 36 + bright * 26));
      return `rgb(${r},${g},${b})`;
    },
    // 3: Pistilo y estambres interiores (oro suave y anteras oscuras)
    3: (s) => {
      const r = Math.min(255, Math.round(148 + s * 98));
      const g = Math.min(255, Math.round(108 + s * 102));
      const b = Math.min(255, Math.round(38 + s * 58));
      return `rgb(${r},${g},${b})`;
    },
    // 4: Tallos y hojas envainadoras (verde glauco ceroso)
    4: (s) => {
      const r = Math.round(28 + s * 46);
      const g = Math.round(58 + s * 78);
      const b = Math.round(48 + s * 54);
      return `rgb(${r},${g},${b})`;
    },
  });

  const TULIPS = [
    {
      ox: 0.04,
      oy: 0.36,
      oz: 0.02,
      scale: 1.02,
      tiltX: 0.3,
      tiltY: -0.16,
      tiltZ: -0.08,
      delay: 0.0,
      phase: 0.0,
    },
    {
      ox: -0.68,
      oy: 0.04,
      oz: 0.16,
      scale: 0.94,
      tiltX: 0.36,
      tiltY: 0.26,
      tiltZ: 0.34,
      delay: 0.85,
      phase: 2.0,
    },
    {
      ox: 0.66,
      oy: -0.14,
      oz: 0.26,
      scale: 0.88,
      tiltX: 0.38,
      tiltY: -0.28,
      tiltZ: -0.32,
      delay: 1.65,
      phase: 3.9,
    },
  ];

  function renderSingleTulip(engine, cfg, bloom, time, camRot) {
    const { ox, oy, oz, scale, tiltX, tiltY, tiltZ, phase } = cfg;

    const swayZ = Math.sin(time * 0.88 + phase) * 0.04;
    const swayX = Math.cos(time * 0.65 + phase) * 0.028;

    const flowerRot = matMul(
      camRot,
      matMul(
        rotZMat(tiltZ + swayZ),
        matMul(
          rotXMat(tiltX + swayX),
          rotYMat(tiltY + Math.sin(time * 0.38 + phase) * 0.055)
        )
      )
    );

    const baseX = camRot[0] * ox + camRot[1] * oy + camRot[2] * oz;
    const baseY = camRot[3] * ox + camRot[4] * oy + camRot[5] * oz;
    const baseZ = camRot[6] * ox + camRot[7] * oy + camRot[8] * oz;

    const PETALS = 6;
    const N_U = 62;
    const N_V = 28;

    // 1) Tépalos del cáliz (3 exteriores envolventes + 3 interiores más cerrados)
    for (let p = 0; p < PETALS; p++) {
      const isOuter = p % 2 === 0;
      const petalAngle = (p * Math.PI * 2) / PETALS + (isOuter ? 0 : 0.05);
      const M = matMul(flowerRot, rotYMat(petalAngle));

      const petalLen = (isOuter ? 0.96 : 1.01) * scale;
      const maxHalfW = (isOuter ? 0.37 : 0.34) * scale * (0.74 + 0.26 * bloom);
      const du = 1 / N_U;
      const ds = petalLen * du;

      let cy = 0;
      let cz = (isOuter ? 0.058 : 0.036) * scale;

      for (let i = 0; i <= N_U; i++) {
        const u = i * du;

        // Capullo ovoide cerrado -> copa de tulipán abierta
        const thetaClosed = (isOuter ? 0.7 : 0.64) - 1.36 * Math.pow(u, 0.96);
        const thetaOpen =
          (isOuter ? 0.84 : 0.76) -
          (isOuter ? 0.82 : 0.94) * Math.pow(u, 0.86);

        const theta = thetaClosed + (thetaOpen - thetaClosed) * bloom;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        if (i > 0) {
          cy += cosT * ds;
          cz += sinT * ds;
        }

        // Perfil ancho y redondeado de pétalo de tulipán, afilado suavemente en la punta
        const profile =
          Math.pow(Math.sin(u * Math.PI), 0.56) * (0.94 + 0.24 * Math.sin(u * Math.PI * 0.75));
        const halfW = Math.max(0.005, maxHalfW * profile);

        const cupDepth = (isOuter ? 0.28 : 0.32) * (1 - 0.15 * u);
        const baseGlow = 0.68 + 0.38 * Math.pow(u, 0.6);
        const partType = u < 0.2 ? 2 : 1;

        for (let j = 0; j <= N_V; j++) {
          const v = (j / N_V) * 2 - 1;
          const px = v * halfW;

          const cup = cupDepth * (1 - v * v) * halfW;
          const dCupDv = -2 * cupDepth * v * halfW;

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

          // Sutil iluminación aterciopelada en el borde superior del cáliz
          const rimBoost = u > 0.78 ? 1.0 + 0.18 * ((u - 0.78) / 0.22) : 1.0;
          const midRib = 1.0 + 0.09 * (1 - Math.abs(v));
          engine.plotPoint(wx, wy, wz, nx, ny, nz, partType, baseGlow * rimBoost * midRib);
        }
      }
    }

    // 2) Pistilo central y 6 estambres cortos en el fondo de la copa
    if (bloom > 0.22) {
      const innerVis = Math.min(1, (bloom - 0.22) / 0.78);

      // Pistilo central erguido
      const pistilH = 0.44 * scale * (0.4 + 0.6 * innerVis);
      for (let i = 0; i <= 16; i++) {
        const u = i / 16;
        const py = u * pistilH;
        const radius = (u > 0.82 ? 0.042 : 0.024) * scale;

        for (let a = 0; a < 6; a++) {
          const ang = (a * Math.PI * 2) / 6;
          const px = Math.cos(ang) * radius;
          const pz = Math.sin(ang) * radius;

          const wx = baseX + flowerRot[0] * px + flowerRot[1] * py + flowerRot[2] * pz;
          const wy = baseY + flowerRot[3] * px + flowerRot[4] * py + flowerRot[5] * pz;
          const wz = baseZ + flowerRot[6] * px + flowerRot[7] * py + flowerRot[8] * pz;

          engine.plotPoint(wx, wy, wz, Math.cos(ang), 0.4, Math.sin(ang), 3, u > 0.8 ? 1.18 : 0.85);
        }
      }

      // Estambres cortos rodeando el pistilo
      const stamenLen = 0.36 * scale * (0.4 + 0.6 * innerVis);
      for (let s = 0; s < 6; s++) {
        const ang = (s * Math.PI * 2) / 6 + 0.52;
        const M = matMul(flowerRot, rotYMat(ang));

        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          const px = 0;
          const py = u * stamenLen;
          const pz = (0.045 + u * 0.055 * innerVis) * scale;

          const wx = baseX + M[0] * px + M[1] * py + M[2] * pz;
          const wy = baseY + M[3] * px + M[4] * py + M[5] * pz;
          const wz = baseZ + M[6] * px + M[7] * py + M[8] * pz;

          const isAnther = u > 0.72;
          engine.plotPoint(wx, wy, wz, 0.2, 0.6, 0.8, 3, isAnther ? 0.58 : 1.05);
        }
      }
    }

    // 3) Tallo liso y firme de tulipán
    const stemEnd = {
      x: ox * 0.32,
      y: -1.9,
      z: oz - 0.1,
    };
    const ctrl = {
      x: ox * 0.86 + swayZ * 0.32,
      y: oy - 0.92,
      z: oz - 0.04,
    };

    for (let i = 0; i <= 54; i++) {
      const t = i / 54;
      const inv = 1 - t;
      const sx = inv * inv * ox + 2 * inv * t * ctrl.x + t * t * stemEnd.x;
      const sy = inv * inv * oy + 2 * inv * t * ctrl.y + t * t * stemEnd.y;
      const sz = inv * inv * oz + 2 * inv * t * ctrl.z + t * t * stemEnd.z;

      const r = 0.042 * scale;
      for (let a = 0; a < 7; a++) {
        const ang = (a * Math.PI * 2) / 7;
        const px = sx + Math.cos(ang) * r;
        const py = sy;
        const pz = sz + Math.sin(ang) * r;

        const wx = camRot[0] * px + camRot[1] * py + camRot[2] * pz;
        const wy = camRot[3] * px + camRot[4] * py + camRot[5] * pz;
        const wz = camRot[6] * px + camRot[7] * py + camRot[8] * pz;

        engine.plotPoint(wx, wy, wz, Math.cos(ang), 0.12, Math.sin(ang), 4, 0.62 * (1 - t * 0.32));
      }
    }

    // 4) Hojas largas envainadoras características del tulipán
    const leafConfigs = [
      { tPos: 0.5, dir: -1, len: 1.05 * scale, spread: 0.44, zBias: 0.14 },
      { tPos: 0.66, dir: 1, len: 0.98 * scale, spread: 0.48, zBias: 0.2 },
    ];

    for (const leaf of leafConfigs) {
      const t = leaf.tPos;
      const inv = 1 - t;
      const lx0 = inv * inv * ox + 2 * inv * t * ctrl.x + t * t * stemEnd.x;
      const ly0 = inv * inv * oy + 2 * inv * t * ctrl.y + t * t * stemEnd.y;
      const lz0 = inv * inv * oz + 2 * inv * t * ctrl.z + t * t * stemEnd.z;

      for (let i = 0; i <= 34; i++) {
        const u = i / 34;
        const width = Math.pow(Math.sin(u * Math.PI), 0.65) * 0.15 * scale;
        // Nace abrazando el tallo y sube con curvatura amplia hacia afuera
        const archX = leaf.dir * Math.pow(u, 1.35) * leaf.spread * leaf.len;
        const archY = Math.sin(u * 1.65) * leaf.len * 0.88;
        const archZ = Math.sin(u * Math.PI * 0.75) * leaf.zBias * scale;

        for (let v = -1; v <= 1; v += 0.25) {
          // Canaleta longitudinal en V suave propia de la hoja de tulipán
          const trough = (1 - v * v) * 0.04 * scale;
          const px = lx0 + archX + v * width * 0.75;
          const py = ly0 + archY - Math.abs(v) * width * 0.22;
          const pz = lz0 + archZ + v * width * 0.55 - trough;

          const wx = camRot[0] * px + camRot[1] * py + camRot[2] * pz;
          const wy = camRot[3] * px + camRot[4] * py + camRot[5] * pz;
          const wz = camRot[6] * px + camRot[7] * py + camRot[8] * pz;

          engine.plotPoint(
            wx,
            wy,
            wz,
            0.22 * leaf.dir - v * 0.35,
            0.55,
            0.78,
            4,
            0.56 + 0.14 * (1 - Math.abs(v))
          );
        }
      }
    }
  }

  // Ilustración 2D botánica del tulipán (silueta para la tarjeta del almanaque)
  const TULIP_SVG_2D = `
    <svg class="flower-svg" viewBox="0 0 220 260" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="tulip-petal-outer" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ff8da1" />
          <stop offset="48%" stop-color="#e63b5a" />
          <stop offset="86%" stop-color="#b51c3b" />
          <stop offset="100%" stop-color="#e39d3b" />
        </linearGradient>
        <linearGradient id="tulip-petal-center" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ffb3c0" />
          <stop offset="45%" stop-color="#f54d6c" />
          <stop offset="85%" stop-color="#bf1f3f" />
          <stop offset="100%" stop-color="#f0b24a" />
        </linearGradient>
        <linearGradient id="tulip-petal-inner" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#ff6b85" />
          <stop offset="65%" stop-color="#a81736" />
          <stop offset="100%" stop-color="#751028" />
        </linearGradient>
        <linearGradient id="tulip-stem" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#699c7a" />
          <stop offset="100%" stop-color="#2a4f3b" />
        </linearGradient>
        <linearGradient id="tulip-leaf" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#5d9472" />
          <stop offset="100%" stop-color="#284a38" />
        </linearGradient>
      </defs>

      <!-- Tallo recto y firme -->
      <path d="M110 126 C110 166, 108 205, 110 248" stroke="url(#tulip-stem)" stroke-width="5.5" stroke-linecap="round" />

      <!-- Hojas anchas envainadoras -->
      <path d="M108 232 C84 202, 56 154, 58 104 C74 134, 94 176, 108 214 Z" fill="url(#tulip-leaf)" stroke="#7ab38e" stroke-width="1.2" />
      <path d="M111 238 C136 206, 166 164, 168 118 C150 144, 128 182, 111 218 Z" fill="url(#tulip-leaf)" stroke="#6fa682" stroke-width="1.2" />

      <!-- Tépalos interiores traseros (asomando en la boca de la copa) -->
      <path d="M110 112 C86 82, 86 44, 110 22 C134 44, 134 82, 110 112 Z" fill="url(#tulip-petal-inner)" stroke="#ff9aad" stroke-width="1.1" />
      <path d="M106 116 C78 96, 68 62, 76 34 C96 48, 106 80, 106 116 Z" fill="url(#tulip-petal-inner)" opacity="0.92" />
      <path d="M114 116 C142 96, 152 62, 144 34 C124 48, 114 80, 114 116 Z" fill="url(#tulip-petal-inner)" opacity="0.92" />

      <!-- Tépalos laterales envolventes -->
      <path d="M110 130 C72 128, 56 88, 66 42 C86 58, 98 92, 110 130 Z" fill="url(#tulip-petal-outer)" stroke="#ffb5c3" stroke-width="1.2" />
      <path d="M110 130 C148 128, 164 88, 154 42 C134 58, 122 92, 110 130 Z" fill="url(#tulip-petal-outer)" stroke="#ffb5c3" stroke-width="1.2" />

      <!-- Tépalo central frontal (cierra el cáliz en copa) -->
      <path d="M110 132 C78 126, 76 74, 110 34 C144 74, 142 126, 110 132 Z" fill="url(#tulip-petal-center)" stroke="#ffd0d9" stroke-width="1.35" />

      <!-- Nervadura y brillo sedoso central -->
      <path d="M110 124 Q110 82 110 46" stroke="#ffe1e7" stroke-opacity="0.4" stroke-width="1.2" stroke-linecap="round" />
      <path d="M90 112 Q82 82 74 56" stroke="#ffd2db" stroke-opacity="0.28" stroke-width="1" stroke-linecap="round" />
      <path d="M130 112 Q138 82 146 56" stroke="#ffd2db" stroke-opacity="0.28" stroke-width="1" stroke-linecap="round" />
    </svg>
  `;

  global.FloraRegistry.register({
    id: "tulips",
    code: "02",
    name: "Tulipanes",
    latinName: "Tulipa gesneriana",
    subtitle: "Tres copas carmesí · hojas envainadoras",
    dedication: "Tulipanes para iluminar tus días.",
    dedicationDelay: 6.0,
    hideDedication: true,
    accentColor: "#ff5c7a",
    glowColor: "rgba(255, 92, 122, 0.24)",
    palette: TULIP_PALETTE,
    svg2D: TULIP_SVG_2D,

    render3D(engine, elapsed, camRot) {
      for (const tulip of TULIPS) {
        const localT = Math.max(0, elapsed - tulip.delay);
        const rawBloom = Math.min(1, localT / 6.2);
        const eased = easeInOutSine(rawBloom);
        const breathe = rawBloom >= 1 ? Math.sin(elapsed * 0.85 + tulip.phase) * 0.022 : 0;
        const bloom = Math.max(0, Math.min(1.05, eased + breathe));

        renderSingleTulip(engine, tulip, bloom, elapsed, camRot);
      }
    },
  });
})(window);
