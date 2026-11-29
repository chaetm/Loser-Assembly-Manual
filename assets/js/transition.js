/* =========================================================
   화면 전환: 블록이 조립되어 화면을 덮고 → 화면이 바뀌고 → 해체되며 빠짐
   ---------------------------------------------------------
   - 큰 정사각형 몇 개(1·2·3·4칸), 지정 5색
   - 모두 같은 방향(좌·우·상·하 중 하나)에서 들어와 그대로 지나감
   - <body> 맨 처음에 불러와야 새 페이지에서 깜빡임이 없음
   - 다른 스크립트에서는 Transition.go("주소 또는 #id") 로 사용
   ========================================================= */

const Transition = (() => {
  "use strict";

  const SIZES = [4, 3, 2, 1];                       // 칸 수 (큰 것부터)
  const DIVIDE = 10;                                // 화면 긴 변을 나누는 칸 수: 작을수록 블록이 큼
  const DIRS = ["left", "right", "top", "bottom"];  // 들어오기 시작하는 쪽
  const COLORS = Object.values(Common.CATS).map((c) => c.bg);
  const MOVE = 480;                                 // 블록 하나의 이동 시간 (ms)
  const SPREAD = 160;                               // 앞뒤 블록의 시차 범위 (ms)
  const EASE = Common.EASE;
  const KEY = "assembly-transition";
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

  let layer = null;
  let blocks = [];
  let busy = false;
  let dir = "left";

  // 화면 전체를 크기가 다른 정사각형으로 빈틈없이 채움
  function pack() {
    const unit = Math.ceil(Math.max(innerWidth, innerHeight) / DIVIDE);
    const cols = Math.ceil(innerWidth / unit), rows = Math.ceil(innerHeight / unit);
    const grid = Array.from({ length: rows }, () => Array(cols).fill(null));
    const list = [];

    const free = (x, y, s) => {
      for (let j = y; j < Math.min(y + s, rows); j++)
        for (let i = x; i < Math.min(x + s, cols); i++)
          if (grid[j][i] !== null) return false;
      return true;
    };

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y][x] !== null) continue;
        const fit = SIZES.filter((s) => free(x, y, s));
        // 대부분 들어갈 수 있는 큰 크기로
        const s = fit[Math.floor(Math.random() ** 3 * fit.length)];

        // 맞닿은 블록과 다른 색
        const near = new Set();
        for (let k = 0; k < s; k++) {
          if (x > 0 && y + k < rows) near.add(grid[y + k][x - 1]);
          if (y > 0 && x + k < cols) near.add(grid[y - 1][x + k]);
        }
        const options = COLORS.filter((c) => !near.has(c));
        const pool = options.length ? options : COLORS;
        const color = pool[Math.floor(Math.random() * pool.length)];

        for (let j = y; j < Math.min(y + s, rows); j++)
          for (let i = x; i < Math.min(x + s, cols); i++) grid[j][i] = color;
        list.push({ x: x * unit, y: y * unit, s: s * unit, color });
      }
    }
    return list;
  }

  function build(list) {
    clear();
    layer = document.createElement("div");
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = "position:fixed;inset:0;z-index:1000;overflow:hidden";
    blocks = list.map((b) => {
      const el = document.createElement("i");
      // 1px 겹쳐서 블록 사이 틈이 보이지 않게
      el.style.cssText =
        `position:absolute;left:${b.x}px;top:${b.y}px;width:${b.s + 1}px;height:${b.s + 1}px;background:${b.color}`;
      layer.appendChild(el);
      return { ...b, el };
    });
    document.documentElement.appendChild(layer);
  }

  function clear() {
    layer?.remove();
    layer = null;
    blocks = [];
  }

  // 화면 밖으로 밀어낸 위치 (side 쪽)
  function offset(side) {
    const far = Math.ceil(Math.max(innerWidth, innerHeight) * 1.5);
    const [x, y] = { left: [-far, 0], right: [far, 0], top: [0, -far], bottom: [0, far] }[side];
    return `translate(${x}px, ${y}px)`;
  }

  // 모두 같은 거리를 같은 속도로. 진행 방향의 앞쪽 블록이 먼저 출발해 서로 겹치지 않음
  function play(entering) {
    const opposite = { left: "right", right: "left", top: "bottom", bottom: "top" }[dir];
    const away = offset(entering ? dir : opposite), home = "translate(0px, 0px)";
    const lead = (b) => {
      if (dir === "left")   return (b.x + b.s) / innerWidth;
      if (dir === "right")  return 1 - b.x / innerWidth;
      if (dir === "top")    return (b.y + b.s) / innerHeight;
      return 1 - b.y / innerHeight;
    };
    return Promise.all(blocks.map((b) => b.el.animate(
      [{ transform: entering ? away : home }, { transform: entering ? home : away }],
      { duration: MOVE, delay: SPREAD * Math.max(0, Math.min(1, 1 - lead(b))), easing: EASE, fill: "both" }
    ).finished));
  }

  async function reveal() {
    if (!layer) return;
    layer.style.pointerEvents = "none";
    await play(false);
    clear();
    busy = false;
  }

  async function go(url) {
    const target = new URL(url || "#", location.href);
    const samePage = target.pathname === location.pathname;
    const change = () => {
      if (samePage) location.hash = target.hash;
      else location.href = target.href;
    };
    if (reduceMotion) return change();
    if (busy || target.href === location.href) return;
    busy = true;

    dir = DIRS[Math.floor(Math.random() * DIRS.length)];
    const list = pack();
    build(list);
    await play(true);

    if (samePage) {
      change();
      // 화면 내용이 바뀐 뒤에 걷어냄
      setTimeout(reveal, 80);
    } else {
      // 새 페이지가 같은 조립 상태에서 이어받도록 저장
      try { sessionStorage.setItem(KEY, JSON.stringify({ list, dir, at: Date.now() })); } catch {}
      change();
    }
  }

  // 이전 페이지에서 넘어온 경우: 덮인 상태로 시작해서 걷어냄
  function resume() {
    let saved = null;
    try {
      saved = JSON.parse(sessionStorage.getItem(KEY));
      sessionStorage.removeItem(KEY);
    } catch {}
    if (!saved || reduceMotion || Date.now() - saved.at > 5000) return;
    busy = true;
    dir = saved.dir || dir;
    build(saved.list);
    const start = () => setTimeout(reveal, 80);
    if (document.readyState === "loading") addEventListener("DOMContentLoaded", start);
    else start();
  }

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest("a[href]");
    if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
    const url = new URL(a.href, location.href);
    if (url.protocol !== location.protocol || url.host !== location.host) return;
    e.preventDefault();
    go(a.getAttribute("href"));
  });

  // 브라우저 뒤로가기로 돌아왔을 때 덮개가 남아 있지 않게
  addEventListener("pageshow", (e) => {
    if (e.persisted) { clear(); busy = false; }
  });

  resume();
  return { go };
})();
