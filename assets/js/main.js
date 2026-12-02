/* =========================================================
   폐급 조립 설명서 — 메인 블록 조립
   ---------------------------------------------------------
   규칙
   1. 모든 블록은 정사각형, 한 변은 그리드의 1 · 2 · 3 · 4 · 6칸
      (한 칸의 크기는 화면 크기로만 정해짐: 배치가 어떻게 나와도 같은 단계는 늘 같은 크기)
   2. 새 블록은 이미 놓인 블록의 한 변에 붙고, 모서리를 맞춰 정렬된다
   3. 블록끼리 겹치지 않으며, 전체는 화면에 들어가는 칸 수(cols × rows) 안에 들어간다
   4. 색은 지정된 5가지 분류색 중에서 고르되, 맞닿은 블록끼리는 같은 색 금지
   5. 메뉴 블록 중 하나는 항상 가장 큰 5단계(6칸)
   6. 메뉴 블록 4개는 서로 다른 색, 지난 조립과도 다른 색
   7. 블록은 수직·수평으로만 이동 (대각선 이동 없음)
   ========================================================= */

(() => {
  "use strict";

  // ---------- 설정 ----------
  const UNIT = 46;              // px
  const MAX_COLS = 14;          // 조립 영역 최대 가로 칸 수
  const MAX_ROWS = 16;          // 조립 영역 최대 세로 칸 수
  const GRID_N = 12;            // 화면에 칸이 (짧은 쪽으로) 이 정도 들어가도록 한 칸의 크기를 정함
  const INTERVAL = 4500;        // 자동 재조립 간격 (ms)
  const MAX_DECO = 4;           // 장식 블록 최대 개수
  const T_SIZE = 350;           // 크기·색 변경 시간 (ms)
  const T_MOVE = 520;           // 가로 또는 세로 한 번 이동 시간 (ms)
  const STAGGER = 70;           // 블록 사이 시차 (ms)
  const EASE = Common.EASE;

  const CATEGORIES = Object.entries(Common.CATS).map(([key, c]) => ({ key, ...c }));

  // 메뉴: href는 하위 페이지를 만들면 그 경로로 바꾸면 됨
  const NAV = [
    { id: "manual",      lines: ["조립", "설명서"],     href: "manual.html" },
    { id: "disassemble", lines: ["다시", "해체하기"],   href: "disassemble.html" },
    { id: "about",       lines: ["프로젝트", "소개"],   href: "about.html" },
    { id: "stories",     lines: ["조립된", "이야기들"], href: "stories.html" },
  ];

  const NAV_SIZES  = [3, 4];               // 138, 184 (+ 가끔 276)
  const DECO_SIZES = [1, 1, 2, 2, 3, 4];   // 작은 조각이 더 자주 나오도록 가중

  // ---------- 유틸 ----------
  const rand = (n) => Math.floor(Math.random() * n);
  const pick = (arr) => arr[rand(arr.length)];
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = rand(i + 1);
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const overlaps = (x, y, s, q) =>
    x < q.x + q.s && x + s > q.x && y < q.y + q.s && y + s > q.y;

  const touches = (a, b) => {
    const xo = Math.min(a.x + a.s, b.x + b.s) - Math.max(a.x, b.x);
    const yo = Math.min(a.y + a.s, b.y + b.s) - Math.max(a.y, b.y);
    const vertical   = xo > 0 && (a.y + a.s === b.y || b.y + b.s === a.y);
    const horizontal = yo > 0 && (a.x + a.s === b.x || b.x + b.s === a.x);
    return vertical || horizontal;
  };

  const bbox = (list) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of list) {
      x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + b.s); y1 = Math.max(y1, b.y + b.s);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };

  // ---------- DOM ----------
  const stage = document.getElementById("stage");
  const progressEl = document.getElementById("progress");
  const btn = document.getElementById("reassemble");

  const navBlocks = NAV.map((n) => {
    const el = document.createElement("a");
    el.className = "block block--nav";
    el.href = n.href;
    el.innerHTML =
      `<span class="face"><span class="block-label">${n.lines.join("<br>")}</span>` +
      `<span class="block__arrow" aria-hidden="true"><svg class="arw" viewBox="0 0 24 24" aria-hidden="true"><path d="M1 12H22M13 3.5L22 12L13 20.5"/></svg></span></span>`;
    el.setAttribute("aria-label", n.lines.join(" "));
    stage.appendChild(el);
    return { el, face: el.firstChild, kind: "nav", s: 3, x: 0, y: 0, cat: null };
  });

  const decoBlocks = Array.from({ length: MAX_DECO }, () => {
    const el = document.createElement("div");
    el.className = "block block--deco is-hidden";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = '<span class="face"></span>';
    stage.appendChild(el);
    return { el, face: el.firstChild, kind: "deco", s: 1, x: 0, y: 0, cat: null, active: false };
  });

  // ---------- 화면에서의 한 칸 크기 ----------
  // 배치 모양과 상관없이 화면 크기로만 정함 → 같은 단계의 블록은 언제나 같은 크기.
  // 그 크기로 화면에 들어가는 칸 수(cols × rows)가 곧 조립이 들어갈 수 있는 범위
  const grid = { u: UNIT, cols: MAX_COLS, rows: MAX_ROWS };
  function measureGrid() {
    const r = stage.getBoundingClientRect();
    const pad = parseFloat(getComputedStyle(stage.parentElement).paddingTop);
    const h = r.height - pad;
    grid.w = r.width; grid.h = h;
    grid.u = Math.max(1, Math.min(r.width, h) / GRID_N);
    grid.cols = Math.min(MAX_COLS, Math.floor(r.width / grid.u + 1e-6));
    grid.rows = Math.min(MAX_ROWS, Math.floor(h / grid.u + 1e-6));
    return grid;
  }

  // ---------- 조립 알고리즘 ----------
  function tryLayout(items) {
    const placed = [];
    for (const it of items) {
      if (!placed.length) {
        it.x = 0; it.y = 0; placed.push(it);
        continue;
      }
      const s = it.s;
      const cands = [];
      for (const p of placed) {
        // 이웃 블록의 네 변 × 양 끝 모서리 정렬
        const opts = [
          [p.x + p.s, p.y], [p.x + p.s, p.y + p.s - s],   // 오른쪽
          [p.x - s,   p.y], [p.x - s,   p.y + p.s - s],   // 왼쪽
          [p.x, p.y + p.s], [p.x + p.s - s, p.y + p.s],   // 아래
          [p.x, p.y - s],   [p.x + p.s - s, p.y - s],     // 위
        ];
        for (const [x, y] of opts) {
          if (placed.some((q) => overlaps(x, y, s, q))) continue;
          const bb = bbox([...placed, { x, y, s }]);
          if (bb.w > grid.cols || bb.h > grid.rows) continue;
          // 작게 뭉칠수록 유리하되, 무작위성을 섞어 매번 다른 모양
          cands.push({ x, y, score: bb.w * bb.h * (0.7 + Math.random() * 0.8) });
        }
      }
      if (!cands.length) return false;
      cands.sort((a, b) => a.score - b.score);
      const c = cands[rand(Math.min(3, cands.length))];
      it.x = c.x; it.y = c.y;
      placed.push(it);
    }
    return true;
  }

  function assignColors(active) {
    // 메뉴: 서로 다른 색 + 가능하면 지난번과 다른 색
    let perm;
    for (let t = 0; t < 20; t++) {
      perm = shuffle(CATEGORIES).slice(0, navBlocks.length);
      if (navBlocks.every((b, i) => b.cat !== perm[i])) break;
    }
    navBlocks.forEach((b, i) => (b.cat = perm[i]));

    // 장식: 맞닿은 블록과 다른 색
    for (const d of active.filter((b) => b.kind === "deco")) {
      const banned = new Set(
        active.filter((o) => o !== d && o.cat && touches(o, d)).map((o) => o.cat)
      );
      const options = CATEGORIES.filter((c) => !banned.has(c));
      d.cat = pick(options.length ? options : CATEGORIES);
    }
  }

  let active = [];

  function assemble() {
    measureGrid();
    // 크기 정하기
    // 메뉴 블록 하나는 항상 가장 큰 5단계(276px = 6칸): 전부 작아져 휑해지는 일이 없게
    const bigIdx = rand(navBlocks.length);
    navBlocks.forEach((b, i) => (b.s = i === bigIdx ? 6 : pick(NAV_SIZES)));

    const decoCount = 2 + rand(MAX_DECO - 1); // 2–4개
    decoBlocks.forEach((b, i) => {
      b.active = i < decoCount;
      b.s = pick(DECO_SIZES);
      b.cat = null;
    });

    const items = [...navBlocks, ...decoBlocks.filter((b) => b.active)];

    // 가장 큰 블록을 중심에 먼저 두고, 나머지는 무작위 순서
    let ok = false;
    for (let attempt = 0; attempt < 60 && !ok; attempt++) {
      const sorted = items.slice().sort((a, b) => b.s - a.s);
      const order = [sorted[0], ...shuffle(sorted.slice(1))];
      ok = tryLayout(order);
      if (ok) active = order;
    }
    // 드물게 칸이 모자라면, 가장 큰 블록(6칸)은 그대로 두고 그다음으로 큰 블록부터 한 단계씩 줄임
    for (let step = 0; step < 12 && !ok; step++) {
      const next = items.filter((b) => b.s !== 6 && b.s > 1).sort((a, b) => b.s - a.s)[0];
      if (!next) break;
      next.s -= 1;
      for (let attempt = 0; attempt < 20 && !ok; attempt++) {
        const sorted = items.slice().sort((a, b) => b.s - a.s);
        const order = [sorted[0], ...shuffle(sorted.slice(1))];
        ok = tryLayout(order);
        if (ok) active = order;
      }
    }
    assignColors(active);
  }

  // ---------- 그리기 ----------
  const allBlocks = [...navBlocks, ...decoBlocks];

  // 바깥 상자: 가로(translate)와 세로(transform) 이동 — 시작 시점을 어긋나게 해서 직각으로만
  // 면(face): 크기(scale)와 색 — 모두 GPU에서 처리되어 부드러움
  function animateTo(b, { delay, xAt, yAt }) {
    const size = `${T_SIZE}ms ${EASE} ${delay}ms`;
    b.el.style.transition = [
      `translate ${T_MOVE}ms ${EASE} ${delay + xAt}ms`,
      `transform ${T_MOVE}ms ${EASE} ${delay + yAt}ms`,
      `opacity ${T_SIZE}ms ease ${delay}ms`,
    ].join(", ");
    b.face.style.transition = [`scale ${size}`, `background-color ${size}`, `color ${size}`].join(", ");
  }
  const still = (b) => { b.el.style.transition = b.face.style.transition = "none"; };

  const setPosition = (b) => {
    b.el.style.translate = `${b.px}px 0px`;
    b.el.style.transform = `translateY(${b.py}px)`;
  };
  // 면의 실제 크기 = 지금 화면에서 블록이 가질 수 있는 최대 한 변.
  // 조립 배율이 바뀌어도 그대로이고, 화면 크기가 바뀔 때만 달라짐
  // (조립할 때마다 바꾸면 면 크기와 scale이 어긋나 블록이 순간적으로 커지거나 작아짐)
  let faceSize = 6 * UNIT;
  let faceLimit = faceSize;            // geometry()가 화면 크기로부터 계산
  let cell = UNIT;                     // 지금 화면에서 그리드 한 칸 (px)
  const setScale = (b) => { b.face.style.scale = b.size / faceSize; };
  const setFace = () => {
    faceSize = faceLimit;
    stage.style.setProperty("--face", `${faceSize}px`);
  };

  // 현재 조립(active)이 화면에서 차지할 자리 (px)
  function geometry() {
    const r = stage.getBoundingClientRect();
    const bb = bbox(active);
    // 한 칸의 크기는 고정. 화면이 줄어들어 지금 모양이 넘칠 때만 그만큼 줄임
    // (위쪽 여백만큼은 남겨 타이틀과 높이를 맞춤)
    const { w: gw, h } = measureGrid();
    faceLimit = Math.max(1, Math.min(r.width, h));   // 어떤 블록도 이보다 클 수 없음
    const u = Math.min(grid.u, gw / bb.w, h / bb.h);
    cell = u;
    const ox = (r.width - bb.w * u) / 2 - bb.x * u;
    const oy = (h - bb.h * u) / 2 - bb.y * u;
    return active.map((b) => ({ b, x: ox + b.x * u, y: oy + b.y * u, s: b.s * u }));
  }

  // ---------- 겹침 줄이기 ----------
  const ease = Common.ease;
  // 시뮬레이션에 쓰는 좌표 버퍼 (수만 번 반복되므로 객체를 새로 만들지 않음)
  const X = new Float64Array(NAV.length + MAX_DECO);
  const Y = new Float64Array(X.length), S = new Float64Array(X.length);

  // 이 순서와 방향으로 움직일 때 겹치는 면적의 합 (미리 계산)
  // 합이 limit(지금까지의 최저값) 이상이 되면 선택될 수 없으므로 바로 중단
  function overlapCost(from, targets, order, xFirst, limit) {
    const n = targets.length;
    const end = T_SIZE + T_MOVE * 2 + STAGGER * (n - 1);
    let cost = 0;
    for (let t = 0; t <= end; t += 50) {
      for (let i = 0; i < n; i++) {
        const a = from[i], q = targets[i];
        const local = t - order[i] * STAGGER;
        const ks = ease(local / T_SIZE);
        const first = ease((local - T_SIZE) / T_MOVE), second = ease((local - T_SIZE - T_MOVE) / T_MOVE);
        X[i] = a.x + (q.x - a.x) * (xFirst[i] ? first : second);
        Y[i] = a.y + (q.y - a.y) * (xFirst[i] ? second : first);
        S[i] = a.s + (q.s - a.s) * ks;
      }
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const w = Math.min(X[i] + S[i], X[j] + S[j]) - Math.max(X[i], X[j]);
          if (w <= 0) continue;
          const h = Math.min(Y[i] + S[i], Y[j] + S[j]) - Math.max(Y[i], Y[j]);
          if (h > 0) cost += w * h;
        }
      }
      if (cost >= limit) break;
    }
    return cost;
  }

  // 조립 모양 후보와 움직임 후보를 여러 개 만들어, 가장 덜 겹치는 것을 고름
  function planAssembly(layouts = 8, motions = 60) {
    const snapshot = () => ({ active, state: allBlocks.map(({ x, y, s, cat, active: on }) => ({ x, y, s, cat, active: on })) });
    const restore = (snap) => {
      active = snap.active;
      allBlocks.forEach((b, i) => Object.assign(b, snap.state[i]));
    };
    const previous = snapshot();
    let best = null;
    for (let l = 0; l < layouts; l++) {
      restore(previous);
      assemble();
      const targets = geometry(), snap = snapshot();
      const from = targets.map((q) => (q.b.px == null ? q : { x: q.b.px, y: q.b.py, s: q.b.size }));
      for (let m = 0; m < motions; m++) {
        const order = shuffle(targets.map((_, i) => i));
        const xFirst = targets.map(() => Math.random() < 0.5);
        const cost = overlapCost(from, targets, order, xFirst, best ? best.cost : Infinity);
        if (!best || cost < best.cost) best = { cost, order, xFirst, snap };
      }
    }
    restore(best.snap);
    return best;
  }

  function render({ plan = null } = {}) {
    const targets = geometry();
    if (faceLimit !== faceSize) {       // 화면 크기가 바뀐 경우에만 (애니메이션 없이)
      allBlocks.forEach(still);
      setFace();
      allBlocks.forEach((b) => { if (b.size != null) setScale(b); });
      stage.offsetWidth;                // 바뀐 상태를 먼저 확정한 뒤 다음 전환을 시작
    }
    targets.forEach(({ b, x, y, s }, i) => {
      b.px = x; b.py = y; b.size = s;
      if (plan && !reduceMotion) {
        // 크기 변경 → 첫 번째 축 이동 → 두 번째 축 이동
        const first = T_SIZE, second = T_SIZE + T_MOVE;
        animateTo(b, {
          delay: plan.order[i] * STAGGER,
          xAt: plan.xFirst[i] ? first : second,
          yAt: plan.xFirst[i] ? second : first,
        });
      } else {
        still(b);
      }
      setScale(b);
      setPosition(b);
      b.el.style.setProperty("--bg", b.cat.bg);
      b.el.style.setProperty("--fg", b.cat.fg);

      if (b.kind === "deco") b.el.classList.remove("is-hidden");
    });

    decoBlocks.filter((b) => !b.active).forEach((b) => b.el.classList.add("is-hidden"));
  }

  // 해체: 조형물을 한 줄의 경계선에서 둘로 갈라, 양쪽이 그리드 한 칸씩 벌어짐.
  // 같은 쪽 블록은 모두 같은 거리만큼 움직여서 서로 맞닿은 모서리가 그대로 맞음.
  // 가로로 한 번, 세로로 한 번 번갈아 가름
  let spreadX = true;
  function scatter() {
    spreadX = !spreadX;
    const list = active.filter((b) => b.px != null);
    if (list.length < 2) return;
    const start = (b) => (spreadX ? b.px : b.py);
    const end = (b) => start(b) + b.size;
    const lo = Math.min(...list.map(start)), hi = Math.max(...list.map(end)), mid = (lo + hi) / 2;

    // 경계선 후보 = 블록 모서리. 블록을 가로지르지 않고 가운데에 가까운 선을 고름
    const crossing = (line) => list.filter((b) => start(b) < line - 0.5 && end(b) > line + 0.5).length;
    const lines = [...new Set(list.flatMap((b) => [start(b), end(b)]))].filter((v) => v > lo + 0.5 && v < hi - 0.5);
    const cut = lines.length
      ? lines.sort((a, b) => crossing(a) * 1e4 + Math.abs(a - mid) - (crossing(b) * 1e4 + Math.abs(b - mid)))[0]
      : mid;

    list.forEach((b) => {
      const side = start(b) + b.size / 2 < cut ? -1 : 1;
      animateTo(b, { delay: 0, xAt: 0, yAt: 0 });
      if (spreadX) b.px += side * cell;
      else b.py += side * cell;
      setPosition(b);
    });
  }

  // 첫 등장: 무작위 위치에서 가로·세로로 이동해 조립
  function intro() {
    const r = stage.getBoundingClientRect();
    allBlocks.forEach((b) => {
      b.px = Math.random() * r.width;
      b.py = Math.random() * r.height;
      b.size = 0;
      still(b);
      setScale(b);
      setPosition(b);
    });
    stage.offsetWidth; // 리플로우
  }

  // ---------- 재조립 & 타이머 ----------
  let busy = false;
  let paused = false;

  // 진행 바 = 자동 재조립 타이머. 매 프레임 JS를 돌리지 않고 브라우저 애니메이션에 맡김
  const timer = progressEl.animate(
    [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
    { duration: INTERVAL, fill: "both" }
  );
  timer.pause();
  timer.onfinish = () => reassemble();
  // 멈춰야 할 상황이 아니면 이어서 재생
  function syncTimer() {
    if (!paused && !busy && !document.hidden && !reduceMotion) timer.play();
    else timer.pause();
  }
  const setPaused = (v) => { paused = v; syncTimer(); };

  // 마지막 블록이 도착할 때까지는 다시 조립하지 않음
  function unlockAfterMove() {
    const total = T_SIZE + T_MOVE * 2 + STAGGER * (active.length - 1) + 60;
    setTimeout(() => { busy = false; syncTimer(); }, reduceMotion ? 0 : total);
  }

  function reassemble() {
    if (busy) return;
    busy = true;
    syncTimer();
    timer.currentTime = 0;

    const finish = () => {
      render({ plan: planAssembly() });
      unlockAfterMove();
    };

    if (reduceMotion) return finish();
    scatter();
    setTimeout(finish, T_MOVE);
  }

  // ---------- 이벤트 ----------
  // 메뉴 위에 있을 땐 멈춤 (클릭하려는데 도망가지 않도록)
  navBlocks.forEach((b) => {
    b.el.addEventListener("mouseenter", () => setPaused(true));
    b.el.addEventListener("mouseleave", () => setPaused(false));
    b.el.addEventListener("focus", () => setPaused(true));
    b.el.addEventListener("blur", () => setPaused(false));
  });

  // 다른 탭에 가 있는 동안은 시간을 세지 않음
  document.addEventListener("visibilitychange", syncTimer);

  // 빈 곳 또는 장식 블록 클릭 → 다시 조립
  stage.addEventListener("click", (e) => {
    if (e.target.closest(".block--nav")) return;
    reassemble();
  });

  btn.addEventListener("click", reassemble);

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !e.target.closest("a, button, input, textarea")) {
      e.preventDefault();
      reassemble();
    }
  });

  // 화면 크기가 "실제로" 바뀐 경우에만 같은 조립 형태를 유지한 채 다시 맞춤.
  // (ResizeObserver는 관찰을 시작할 때도 한 번 호출되므로, 크기를 비교하지 않으면
  //  첫 조립 애니메이션이 중간에 끊기고 블록이 확 이동함)
  const stageSize = () => `${stage.clientWidth}x${stage.clientHeight}`;
  let lastSize = stageSize();
  let resizeTimer;
  function refit() {
    if (busy) {                       // 움직이는 중이면 끝난 뒤에 맞춤
      resizeTimer = setTimeout(refit, 200);
      return;
    }
    if (stageSize() === lastSize) return;
    lastSize = stageSize();
    render();
  }
  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(refit, 80);
  }).observe(stage);

  // ---------- 시작 ----------
  assemble();
  geometry();
  setFace();
  intro();
  const firstPlan = planAssembly();
  requestAnimationFrame(() => {
    busy = true;
    render({ plan: firstPlan });
    unlockAfterMove();
  });
})();
