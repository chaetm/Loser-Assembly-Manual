/* =========================================================
   상단 메뉴: 올릴 때마다 다섯 분류색 중 하나를 무작위로 (직전과 다른 색)
   ========================================================= */

(() => {
  "use strict";

  const COLORS = Object.values(Common.CATS).map((c) => [c.bg, c.fg]);
  let last = null;

  document.querySelectorAll(".site-head nav a").forEach((a) => {
    const recolor = () => {
      const options = COLORS.filter((c) => c !== last);
      last = options[Math.floor(Math.random() * options.length)];
      a.style.setProperty("--hc", last[0]);
      a.style.setProperty("--hf", last[1]);
    };
    a.addEventListener("pointerenter", recolor);
    a.addEventListener("focus", recolor);
  });
})();
