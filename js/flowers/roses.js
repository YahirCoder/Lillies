(function (global) {
  "use strict";

  const { Math3D, buildPalette } = global.FloraEngine;
  const { rotXMat, rotYMat, rotZMat, matMul, easeInOutSine } = Math3D;

  const GOLDEN_ANGLE = 2.399963229728653;

  const ROSE_PALETTE = buildPalette({
    // 1: Pétalos principales (rojo terciopelo con bordes rubí luminosos)
    1: (s, bright) => {
      const r = Math.min(255, Math.round(92 + s * 138 + bright * 28));
      const g = Math.min(255, Math.round(10 + s * 34 + bright * 38));
      const b = Math.min(255, Math.round(24 + s * 46 + bright * 34));
      return `rgb(${r},${g},${b})`;
    },
    // 2: Espiral interior / centro aterciopelado (carmesí profundo)
    2: (s, bright) => {
      const r = Math.min(255, Math.round(64 + s * 126 + bright * 24));
      const g = Math.min(255, Math.round(6 + s * 20 + bright * 24));
      const b = Math.min(255, Math.round(18 + s * 30 + bright * 24));
      return `rgb(${r},${g},${b})`;
    },
    // 3: Filo enrollado / centro cálido sutil
    3: (s) => {
      const r = Math.min(255, Math.round(150 + s * 105));
      const g = Math.min(255, Math.round(42 + s * 78));
      const b = Math.min(255, Math.round(58 + s * 70));
      return `rgb(${r},${g},${b})`;
    },
    // 4: Sépalos, tallos con espinas y hojas compuestas (verde rosal profundo)
    4: (s) => {
      const r = Math.round(22 + s * 42);
      const g = Math.round(50 + s * 74);
      const b = Math.round(28 + s * 44);
      return `rgb(${r},${g},${b})`;
    },
  });

  const ROSES = [
    {
      ox: 0.06,
      oy: 0.34,
      oz: 0.04,
      scale: 1.05,
      tiltX: 0.48,
      tiltY: -0.14,
      tiltZ: -0.06,
      delay: 0.0,
      phase: 0.0,
    },
    {
      ox: -0.64,
      oy: 0.02,
      oz: 0.16,
      scale: 0.94,
      tiltX: 0.54,
      tiltY: 0.32,
      tiltZ: 0.34,
      delay: 0.85,
      phase: 2.1,
    },
    {
      ox: 0.62,
      oy: -0.18,
      oz: 0.26,
      scale: 0.88,
      tiltX: 0.58,
      tiltY: -0.28,
      tiltZ: -0.32,
      delay: 1.65,
      phase: 4.1,
    },
  ];

  function renderSingleRose(engine, cfg, bloom, time, camRot) {
    const { ox, oy, oz, scale, tiltX, tiltY, tiltZ, phase } = cfg;

    const swayZ = Math.sin(time * 0.9 + phase) * 0.04;
    const swayX = Math.cos(time * 0.68 + phase) * 0.028;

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

    // 1) Pétalos en espiral filotáctica (del centro hacia el exterior)
    const PETALS = 22;
    const N_U = 24;
    const N_V = 15;

    for (let p = 0; p < PETALS; p++) {
      const tP = p / (PETALS - 1);
      const frac = Math.pow(tP, 1.12); // 0 = corazón central, 1 = pétalo exterior
      const petalAngle = p * GOLDEN_ANGLE + phase * 0.7;
      const M = matMul(flowerRot, rotYMat(petalAngle));

      // Los pétalos exteriores se despliegan primero y más ancho que el corazón central
      const layerDelay = (1 - frac) * 0.34;
      const layerBloom = Math.max(0, Math.min(1, (bloom - layerDelay) / (1 - layerDelay)));

      const petalLen = (0.34 + 0.34 * Math.pow(frac, 0.85)) * scale;
      const maxHalfW = (0.12 + 0.27 * Math.pow(frac, 0.75)) * scale * (0.74 + 0.26 * layerBloom);
      const du = 1 / N_U;
      const ds = petalLen * du;

      let cy = (0.045 - 0.03 * frac) * scale;
      let cz = (0.022 + 0.085 * Math.pow(frac, 1.15) * (0.4 + 0.6 * layerBloom)) * scale;

      for (let i = 0; i <= N_U; i++) {
        const u = i * du;

        // Capullo apretado -> copa en espiral con borde superior suavemente doblado hacia afuera
        const thetaClosed = (0.24 + 0.32 * frac) - (0.62 + 0.2 * frac) * u;
        const rollTip = Math.pow(Math.max(0, (u - 0.7) / 0.3), 1.5) * (0.18 + 0.42 * frac);
        const thetaOpen =
          (0.14 + 0.58 * Math.pow(frac, 0.95)) +
          (0.16 + 0.42 * frac) * u +
          rollTip;

        const theta = thetaClosed + (thetaOpen - thetaClosed) * layerBloom;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        if (i > 0) {
          cy += cosT * ds;
          cz += sinT * ds;
        }

        // Pétalo ancho y redondeado en forma de abanico/corazón
        const profile = Math.pow(Math.sin(u * Math.PI * 0.9), 0.68) * (0.44 + 0.74 * u);
        const halfW = Math.max(0.004, maxHalfW * profile);

        const cupDepth = (0.34 - 0.08 * frac) * (1 - 0.25 * u);
        const creviceShadow = (0.58 + 0.42 * Math.pow(frac, 0.75)) * (0.62 + 0.44 * Math.pow(u, 0.75));
        const partType = frac < 0.38 ? 2 : u > 0.86 && frac > 0.35 ? 3 : 1;

        for (let j = 0; j <= N_V; j++) {
          const v = (j / N_V) * 2 - 1;
          const px = v * halfW;

          // Sutil ondulación en el borde superior del pétalo
          const wave = Math.sin(v * 3.1 + p) * 0.025 * u * u * frac * layerBloom;
          const cup = (cupDepth * (1 - v * v) + wave) * halfW;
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

          // Realce luminoso en el borde enrollado para que la espiral se distinga con claridad
          const rimHighlight = u > 0.74 ? 1.0 + 0.28 * ((u - 0.74) / 0.26) : 1.0;
          engine.plotPoint(wx, wy, wz, nx, ny, nz, partType, creviceShadow * rimHighlight);
        }
      }
    }

    // 2) Cáliz de 5 sépalos verdes bajo la rosa
    for (let s = 0; s < 5; s++) {
      const ang = (s * Math.PI * 2) / 5 + 0.25;
      const M = matMul(flowerRot, rotYMat(ang));
      const sepLen = 0.42 * scale;

      for (let i = 0; i <= 14; i++) {
        const u = i / 14;
        const halfW = Math.sin(u * Math.PI) * 0.085 * scale * (1 - u * 0.45);
        const py = (-0.02 + u * 0.06 - u * u * 0.14 * bloom) * scale;
        const pz = (0.06 + u * sepLen) * scale;

        for (let v = -1; v <= 1; v += 0.4) {
          const px = v * halfW;
          const wx = baseX + M[0] * px + M[1] * py + M[2] * pz;
          const wy = baseY + M[3] * px + M[4] * py + M[5] * pz;
          const wz = baseZ + M[6] * px + M[7] * py + M[8] * pz;

          engine.plotPoint(wx, wy, wz, M[1] * 0.6 + M[2] * 0.6, M[4] * 0.6 + M[5] * 0.6, M[7] * 0.6 + M[8] * 0.6, 4, 0.72);
        }
      }
    }

    // 3) Tallo leñoso con espinas
    const stemEnd = {
      x: ox * 0.28,
      y: -1.9,
      z: oz - 0.12,
    };
    const ctrl = {
      x: ox * 0.84 + swayZ * 0.34,
      y: oy - 0.9,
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

        engine.plotPoint(wx, wy, wz, Math.cos(ang), 0.15, Math.sin(ang), 4, 0.62 * (1 - t * 0.32));
      }
    }

    // Espinas alternas sobre el tallo
    const thorns = [
      { t: 0.24, dir: 1 },
      { t: 0.44, dir: -1 },
      { t: 0.68, dir: 1 },
    ];
    for (const thorn of thorns) {
      const t = thorn.t;
      const inv = 1 - t;
      const tx0 = inv * inv * ox + 2 * inv * t * ctrl.x + t * t * stemEnd.x;
      const ty0 = inv * inv * oy + 2 * inv * t * ctrl.y + t * t * stemEnd.y;
      const tz0 = inv * inv * oz + 2 * inv * t * ctrl.z + t * t * stemEnd.z;

      for (let i = 0; i <= 4; i++) {
        const u = i / 4;
        const px = tx0 + thorn.dir * (0.03 + u * 0.065) * scale;
        const py = ty0 - u * u * 0.032 * scale;
        const pz = tz0 + 0.02 * scale;

        const wx = camRot[0] * px + camRot[1] * py + camRot[2] * pz;
        const wy = camRot[3] * px + camRot[4] * py + camRot[5] * pz;
        const wz = camRot[6] * px + camRot[7] * py + camRot[8] * pz;

        engine.plotPoint(wx, wy, wz, thorn.dir * 0.6, 0.4, 0.7, 4, 0.85);
      }
    }

    // 4) Hojas compuestas de rosal (3 folíolos ovalados por rama)
    const branchConfigs = [
      { tPos: 0.36, dir: -1, scale: 0.92 * scale },
      { tPos: 0.58, dir: 1, scale: 0.86 * scale },
    ];

    const leaflets = [
      { lx: 0.42, ly: 0.08, lz: 0.14, len: 0.36, width: 0.14, rotZ: 0.1 },
      { lx: 0.22, ly: 0.12, lz: 0.1, len: 0.24, width: 0.1, rotZ: 0.95 },
      { lx: 0.24, ly: -0.02, lz: 0.12, len: 0.24, width: 0.1, rotZ: -0.85 },
    ];

    for (const branch of branchConfigs) {
      const t = branch.tPos;
      const inv = 1 - t;
      const bx0 = inv * inv * ox + 2 * inv * t * ctrl.x + t * t * stemEnd.x;
      const by0 = inv * inv * oy + 2 * inv * t * ctrl.y + t * t * stemEnd.y;
      const bz0 = inv * inv * oz + 2 * inv * t * ctrl.z + t * t * stemEnd.z;

      // Peciolo de la hoja
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        const px = bx0 + branch.dir * u * 0.42 * branch.scale;
        const py = by0 + u * 0.08 * branch.scale;
        const pz = bz0 + u * 0.14 * branch.scale;

        const wx = camRot[0] * px + camRot[1] * py + camRot[2] * pz;
        const wy = camRot[3] * px + camRot[4] * py + camRot[5] * pz;
        const wz = camRot[6] * px + camRot[7] * py + camRot[8] * pz;

        engine.plotPoint(wx, wy, wz, 0.2 * branch.dir, 0.7, 0.7, 4, 0.58);
      }

      // Folíolos ovalados
      for (const lf of leaflets) {
        const ax = bx0 + branch.dir * lf.lx * branch.scale;
        const ay = by0 + lf.ly * branch.scale;
        const az = bz0 + lf.lz * branch.scale;
        const cosR = Math.cos(lf.rotZ);
        const sinR = Math.sin(lf.rotZ);

        for (let i = 0; i <= 14; i++) {
          const u = i / 14;
          const w = Math.sin(u * Math.PI) * lf.width * branch.scale;
          const along = u * lf.len * branch.scale;

          for (let v = -1; v <= 1; v += 0.35) {
            const localX = along;
            const localY = v * w;
            const px = ax + branch.dir * (localX * cosR - localY * sinR);
            const py = ay + (localX * sinR + localY * cosR) * 0.75;
            const pz = az + u * 0.08 * branch.scale + Math.abs(v) * 0.02;

            const wx = camRot[0] * px + camRot[1] * py + camRot[2] * pz;
            const wy = camRot[3] * px + camRot[4] * py + camRot[5] * pz;
            const wz = camRot[6] * px + camRot[7] * py + camRot[8] * pz;

            engine.plotPoint(wx, wy, wz, 0.15 * branch.dir, 0.72, 0.68, 4, 0.55 + 0.15 * (1 - Math.abs(v)));
          }
        }
      }
    }
  }

  global.FloraRegistry.register({
    id: "roses",
    code: "03",
    name: "Rosas",
    latinName: "Rosa hybrida",
    hidden: true,
    dedication: "Rosas que nunca se marchitan.",
    dedicationDelay: 6.2,
    hideDedication: true,
    accentColor: "#e63956",
    glowColor: "rgba(230, 57, 86, 0.24)",
    palette: ROSE_PALETTE,

    render3D(engine, elapsed, camRot) {
      for (const rose of ROSES) {
        const localT = Math.max(0, elapsed - rose.delay);
        const rawBloom = Math.min(1, localT / 6.5);
        const eased = easeInOutSine(rawBloom);
        const breathe = rawBloom >= 1 ? Math.sin(elapsed * 0.85 + rose.phase) * 0.022 : 0;
        const bloom = Math.max(0, Math.min(1.05, eased + breathe));

        renderSingleRose(engine, rose, bloom, elapsed, camRot);
      }
    },
  });
})(window);
