(function (global) {
  "use strict";

  const { AsciiEngine } = global.FloraEngine;
  const Registry = global.FloraRegistry;

  const almanacView = document.getElementById("almanac-view");
  const flowerGrid = document.getElementById("flower-grid");
  const specimenCount = document.getElementById("specimen-count");

  const stageView = document.getElementById("stage-view");
  const canvas = document.getElementById("ascii-canvas");
  const dedication = document.getElementById("dedication");
  const backBtn = document.getElementById("back-btn");
  const replayBtn = document.getElementById("replay-btn");
  const stageSpecies = document.getElementById("stage-species");

  const engine = new AsciiEngine(canvas, {
    onFrame(elapsed, flower) {
      const delay = flower.dedicationDelay ?? 6.2;
      if (elapsed > delay && flower.dedication) {
        dedication.classList.add("visible");
      }
    },
  });

  function renderAlmanacCards() {
    const flowers = Registry.getAll();
    flowerGrid.innerHTML = "";

    const totalLabel =
      flowers.length === 1
        ? "01 espécimen registrado"
        : `${String(flowers.length).padStart(2, "0")} especímenes registrados`;
    specimenCount.textContent = totalLabel;

    for (const flower of flowers) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "flower-card";
      card.style.setProperty("--card-accent", flower.accentColor || "#f280b2");
      card.style.setProperty("--card-glow", flower.glowColor || "rgba(242, 128, 178, 0.22)");
      card.setAttribute("aria-label", `Abrir animación 3D de ${flower.name}`);

      card.innerHTML = `
        <span class="card-meta">
          <span class="card-code">N.º ${flower.code || "01"}</span>
          <span class="card-badge">2D → 3D</span>
        </span>
        <span class="card-illustration">
          ${flower.svg2D}
        </span>
        <span class="card-info">
          <strong class="card-name">${flower.name}</strong>
          <em class="card-latin">${flower.latinName || ""}</em>
          <span class="card-subtitle">${flower.subtitle || ""}</span>
        </span>
      `;

      card.addEventListener("click", () => openFlower(flower));
      flowerGrid.appendChild(card);
    }
  }

  function openFlower(flower) {
    if (!flower) return;

    stageView.style.setProperty("--flower-glow", flower.glowColor || "rgba(242, 128, 178, 0.22)");
    stageSpecies.textContent = `${flower.code ? `N.º ${flower.code} · ` : ""}${flower.name}`;
    dedication.textContent = flower.dedication || "";
    dedication.classList.remove("visible");

    almanacView.classList.add("is-hidden");
    stageView.classList.remove("is-hidden");
    stageView.setAttribute("aria-hidden", "false");
    almanacView.setAttribute("aria-hidden", "true");

    engine.setFlower(flower);
    engine.start();
  }

  function closeStage() {
    engine.stop();
    dedication.classList.remove("visible");

    stageView.classList.add("is-hidden");
    stageView.setAttribute("aria-hidden", "true");
    almanacView.classList.remove("is-hidden");
    almanacView.setAttribute("aria-hidden", "false");
  }

  function replayBloom() {
    dedication.classList.remove("visible");
    engine.replay();
  }

  backBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    closeStage();
  });

  replayBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    replayBloom();
  });

  stageView.addEventListener("click", (e) => {
    if (e.target.closest(".stage-controls")) return;
    replayBloom();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !stageView.classList.contains("is-hidden")) {
      closeStage();
    }
  });

  renderAlmanacCards();
})(window);
