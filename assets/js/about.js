/* =========================================================
   프로젝트 소개 — 조형 인터랙션
   1. 제목: 자모 조각이 조립되며 등장
   2. 본문 단어 ↔ 블록: 같은 분류끼리 함께 반응
   3. 조립판: 블록을 끌어 옮기고(46 단위로 붙음), 눌러서 크기 변경
   ========================================================= */

(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rand = (min, max) => min + Math.random() * (max - min);
  const sign = () => (Math.random() < 0.5 ? -1 : 1);

  /* ---------- 1. 제목 ---------- */

  const svg = document.getElementById("headline");

  // 글자 path를 조각(subpath)으로 나눔. 구멍(ㅇ, ㅂ의 안쪽)은 바깥 조각에 묶어 둠
  function splitPieces() {
    const NS = "http://www.w3.org/2000/svg";
    const pieces = [];
    for (const source of [...svg.querySelectorAll("path")]) {
      const subs = source.getAttribute("d").match(/M[^M]+/g).map((d) => {
        const p = document.createElementNS(NS, "path");
        p.setAttribute("d", d);
        svg.appendChild(p);
        const box = p.getBBox();
        const [x, y] = d.slice(1).match(/-?\d*\.?\d+/g).map(Number);
        const point = svg.createSVGPoint();
        point.x = x; point.y = y;
        return { d, p, box, point, area: box.width * box.height };
      }).sort((a, b) => b.area - a.area);

      const groups = [];
      for (const s of subs) {
        const parent = groups.find(({ box, p }) =>
          s.box.x > box.x && s.box.y > box.y &&
          s.box.x + s.box.width < box.x + box.width &&
          s.box.y + s.box.height < box.y + box.height &&
          p.isPointInFill(s.point));
        if (parent) { parent.holes.push(s.d); s.p.remove(); }
        else groups.push({ ...s, holes: [] });
      }
      for (const g of groups) {
        g.p.setAttribute("d", g.d + g.holes.join(""));
        pieces.push({
          el: g.p,
          horizontal: Math.random() < 0.5,   // 조각마다 정해진 한 축으로만 이동
        });
      }
      source.remove();
    }
    return pieces;
  }

  const pieces = splitPieces();

  const move = (piece, d) => {
    piece.el.style.transform = piece.horizontal ? `translate(${d}px, 0px)` : `translate(0px, ${d}px)`;
  };

  function scatter() {
    pieces.forEach((q) => {
      q.el.style.transitionDelay = "0ms";
      move(q, sign() * rand(24, 90));
    });
  }

  function gather(spread = 500) {
    pieces.forEach((q) => {
      q.el.style.transitionDelay = `${rand(0, spread)}ms`;
      q.el.style.opacity = 1;
      move(q, 0);
    });
  }

  if (!reduceMotion) {
    pieces.forEach((q) => (q.el.style.transition = "none"));
    scatter();
    pieces.forEach((q) => (q.el.style.opacity = 0));
    svg.getBoundingClientRect();
    pieces.forEach((q) => (q.el.style.transition = ""));
    setTimeout(gather, 450);   // 화면 전환이 걷힌 뒤 조립
  }

  /* ---------- 조립판 크기: 첫 줄 윗선 ~ 마지막 줄 아랫선에 맞춤 ---------- */

  const play = document.querySelector(".play");
  const text = document.querySelector(".about__text");

  // 줄 간격 때문에 생기는 글자 위아래의 빈 공간
  const leading = (node) => {
    const st = getComputedStyle(node);
    return (parseFloat(st.lineHeight) - parseFloat(st.fontSize)) / 2 || 0;
  };

  function fitBoard() {
    const area = document.getElementById("board");
    if (window.innerWidth <= 860) {
      area.style.width = play.style.marginTop = "";
      return;
    }
    const bar = play.querySelector(".play__bar"), hint = bar.querySelector("span");
    const edge = leading(text);
    play.style.marginTop = `${edge}px`;
    // 조립판 아래에 있는 안내문 글자의 아랫선까지의 높이
    const below = hint.getBoundingClientRect().bottom - leading(hint) - area.getBoundingClientRect().bottom;
    const height = Math.max(240, text.offsetHeight - edge * 2 - below);
    area.style.width = `${(height * 368) / 644}px`;
  }
  // 본문 크기가 바뀔 때(창 크기 변경 포함)만 다시 맞춤
  new ResizeObserver(fitBoard).observe(text);
  document.fonts.ready.then(fitBoard);

  /* ---------- 2 & 3. 조립판 ---------- */

  const UNIT = 46, BOARD_W = 368;
  const SIZES = [46, 92, 138, 184, 276];
  const FACE = 276;          // 면은 가장 큰 크기로 한 번만 그리고 scale로 줄임
  const CATS = Object.fromEntries(Object.entries({
    context: "상황·<br>맥락", action: "행동", reaction: "타인의<br>반응", result: "결과", emotion: "감정",
  }).map(([key, name]) => [key, { name, ...Common.CATS[key] }]));
  // [분류, x, y, 크기]
  const ORIGIN = [
    ["context",    0,   0, 184],
    ["emotion",  230,  46, 138],
    ["action",     0, 184,  92],
    ["reaction",  92, 184, 276],
    ["emotion",    0, 276,  46],
    ["result",     0, 460, 184],
  ];

  const board = document.getElementById("board");
  const terms = [...document.querySelectorAll(".term")];
  let top = 1;

  board.style.setProperty("--face", `${(FACE / BOARD_W) * 100}cqw`);

  // 좌표는 368 기준으로 저장하고 화면에는 cqw 로 표시 (창 크기에 자동으로 맞음)
  function place(b) {
    const s = b.el.style;
    s.translate = `${(b.x / BOARD_W) * 100}cqw 0px`;
    s.transform = `translateY(${(b.y / BOARD_W) * 100}cqw)`;
    if (b.shown === b.s) return;           // 크기가 바뀐 경우에만 갱신
    b.shown = b.s;
    b.face.style.scale = b.s / FACE;
    s.setProperty("--s", b.s);             // 키보드 포커스 테두리 크기
    b.el.setAttribute("aria-label", `${b.el.textContent} 블록, 크기 ${b.s}`);
  }

  function highlight(cat) {
    board.classList.toggle("has-focus", !!cat);
    blocks.forEach((b) => b.el.classList.toggle("is-on", b.cat === cat));
    terms.forEach((t) => t.classList.toggle("is-on", t.dataset.cat === cat));
  }

  // 판에서 크게 벗어나지 않게
  const clamp = (v, s) => Math.max(-UNIT * 2, Math.min(v, (s === "x" ? BOARD_W : 644) - UNIT));

  const blocks = ORIGIN.map(([cat, x, y, size]) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "piece";
    el.style.setProperty("--bg", CATS[cat].bg);
    el.style.setProperty("--fg", CATS[cat].fg);
    el.innerHTML = `<span class="face"><span class="block-label">${CATS[cat].name}</span></span>`;
    board.appendChild(el);
    const b = { el, face: el.firstChild, cat, x, y, s: size };
    place(b);

    const grow = () => {
      b.s = SIZES[(SIZES.indexOf(b.s) + 1) % SIZES.length];
      place(b);
    };

    let drag = null;
    let frame = 0;
    el.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      el.style.zIndex = ++top;
      drag = { px: e.clientX, py: e.clientY, x: b.x, y: b.y, moved: false, k: BOARD_W / board.clientWidth };
    });
    // 마우스 입력은 화면 갱신보다 자주 오므로, 마지막 위치만 프레임당 한 번 처리
    const follow = () => {
      frame = 0;
      if (!drag) return;
      const dx = (drag.cx - drag.px) * drag.k, dy = (drag.cy - drag.py) * drag.k;
      if (!drag.moved && Math.hypot(dx, dy) < 10) return;
      if (!drag.moved) el.classList.add("is-dragging");
      drag.moved = true;
      // 46 단위로 붙고, 한 번에 한 축씩만 이동
      const nx = clamp(drag.x + Math.round(dx / UNIT) * UNIT, "x");
      const ny = clamp(drag.y + Math.round(dy / UNIT) * UNIT, "y");
      if (el.getAnimations().some((a) => a.transitionProperty === "translate" || a.transitionProperty === "transform")) return;
      drag.target = { x: nx, y: ny };
      if (nx === b.x && ny === b.y) return;
      if (Math.abs(nx - b.x) >= Math.abs(ny - b.y)) b.x = nx;
      else b.y = ny;
      place(b);
    };
    el.addEventListener("pointermove", (e) => {
      if (!drag) return;
      drag.cx = e.clientX; drag.cy = e.clientY;
      // 끌기로 판정되기 전의 작은 움직임도 놓치지 않도록 누적 거리는 즉시 확인
      if (!drag.moved && Math.hypot(drag.cx - drag.px, drag.cy - drag.py) * drag.k >= 10) follow();
      else frame ||= requestAnimationFrame(follow);
    });
    const stop = () => { cancelAnimationFrame(frame); frame = 0; };
    const end = () => {
      if (!drag) return;
      if (frame) { stop(); follow(); }     // 아직 처리하지 않은 마지막 위치 반영
      const { moved, target } = drag;
      drag = null;
      el.classList.remove("is-dragging");
      if (!moved) return grow();
      // 남은 축을 마저 이동: 가로 먼저, 그다음 세로
      if (target && (target.x !== b.x || target.y !== b.y)) {
        b.x = target.x; place(b);
        setTimeout(() => { b.y = target.y; place(b); }, reduceMotion ? 0 : 450);
      }
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", () => { stop(); drag = null; el.classList.remove("is-dragging"); });

    // 키보드: Enter/Space = 크기, 방향키 = 이동
    el.addEventListener("click", (e) => { if (e.detail === 0) grow(); });
    el.addEventListener("keydown", (e) => {
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!d) return;
      e.preventDefault();
      b.x = clamp(b.x + d[0] * UNIT, "x");
      b.y = clamp(b.y + d[1] * UNIT, "y");
      place(b);
    });

    el.addEventListener("pointerenter", () => highlight(cat));
    el.addEventListener("pointerleave", () => highlight(null));
    return b;
  });

  terms.forEach((t) => {
    for (const on of ["pointerenter", "focus"]) t.addEventListener(on, () => highlight(t.dataset.cat));
    for (const off of ["pointerleave", "blur"]) t.addEventListener(off, () => highlight(null));
  });

  // 원래 형태로: 가로 이동 → 세로 이동
  document.getElementById("reset").addEventListener("click", () => {
    blocks.forEach((b, i) => {
      const [, x, y, s] = ORIGIN[i];
      b.s = s; b.x = x; place(b);
      setTimeout(() => { b.y = y; place(b); }, reduceMotion ? 0 : 400);
    });
  });
})();
