(function (global) {
  "use strict";

  const flowers = [];
  const byId = new Map();

  const FloraRegistry = {
    register(flower) {
      if (!flower || !flower.id) {
        throw new Error("Cada flor registrada necesita un id único.");
      }
      if (byId.has(flower.id)) {
        const idx = flowers.findIndex((item) => item.id === flower.id);
        flowers[idx] = flower;
      } else {
        flowers.push(flower);
      }
      byId.set(flower.id, flower);
      return flower;
    },

    getAll(includeHidden = false) {
      const list = flowers.slice();
      return includeHidden ? list : list.filter((flower) => !flower.hidden);
    },

    getById(id) {
      return byId.get(id) || null;
    },
  };

  global.FloraRegistry = FloraRegistry;
})(window);
