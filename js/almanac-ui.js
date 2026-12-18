(function (global) {
  "use strict";

  const { AsciiEngine } = global.FloraEngine;
  const Registry = global.FloraRegistry;

  const almanacView = document.getElementById("almanac-view");
  const flowerGrid = document.getElementById("flower-grid");

  const stageView = document.getElementById("stage-view");
  const canvas = document.getElementById("ascii-canvas");
  const dedication = document.getElementById("dedication");
  const backBtn = document.getElementById("back-btn");
  const replayBtn = document.getElementById("replay-btn");

  const engine = new AsciiEngine(canvas, {
    onFrame(elapsed, flower) {
      const delay = flower.dedicationDelay ?? 6.2;
      if (elapsed > delay && flower.dedication && !flower.hideDedication) {
        dedication.classList.add("visible");
      }
    },
  });

  function renderAlmanacCards() {
    const flowers = Registry.getAll();
    flowerGrid.innerHTML = "";

    for (const flower of flowers) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "flower-card";
      card.style.setProperty("--card-accent", flower.accentColor || "#f280b2");
      card.style.setProperty("--card-glow", flower.glowColor || "rgba(242, 128, 178, 0.22)");
      card.setAttribute("aria-label", flower.name);

      const illustration = document.createElement("span");
      illustration.className = "card-illustration";

      const previewCanvas = document.createElement("canvas");
      previewCanvas.className = "card-preview-canvas";
      previewCanvas.setAttribute("aria-hidden", "true");
      illustration.appendChild(previewCanvas);

      const label = document.createElement("strong");
      label.className = "card-name";
      label.textContent = flower.name;

      card.appendChild(illustration);
      card.appendChild(label);

      const previewEngine = new AsciiEngine(previewCanvas, {
        cols: 58,
        rows: 27,
        width: 224,
        height: 186,
        interactive: false,
      });
      previewEngine.setFlower(flower);
      previewEngine.renderStatic(8.5);

      const startHoverPreview = () => previewEngine.start(8.5);
      const stopHoverPreview = () => {
        previewEngine.stop(false);
        previewEngine.renderStatic(8.5);
      };

      card.addEventListener("pointerenter", startHoverPreview);
      card.addEventListener("pointerleave", stopHoverPreview);
      card.addEventListener("focus", startHoverPreview);
      card.addEventListener("blur", stopHoverPreview);
      card.addEventListener("click", () => {
        stopHoverPreview();
        openFlower(flower);
      });

      flowerGrid.appendChild(card);
    }
  }

  function openFlower(flower) {
    if (!flower) return;

    stageView.style.setProperty("--flower-accent", flower.accentColor || "#f280b2");
    stageView.style.setProperty("--flower-glow", flower.glowColor || "rgba(242, 128, 178, 0.22)");
    dedication.textContent = flower.hideDedication ? "" : (flower.dedication || "");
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
