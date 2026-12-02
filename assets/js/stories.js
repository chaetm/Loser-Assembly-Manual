/* =========================================================
   조립된 이야기들 — 갤러리 & 상세
   주소 뒤의 #id 로 화면을 전환 (예: stories.html#what-did-i-do)
   ========================================================= */

(() => {
  "use strict";

  const COLORS = Common.CATS;
  const FIELDS = [
    ["context", "상황/맥락"],
    ["action",  "구체적 행동"],
    ["result",  "결과"],
    ["emotion", "감정"],
  ];
  const THUMB_BOX = 700;     // 썸네일 공통 기준 크기: 이야기끼리 크기 비교가 되도록 같은 배율
  const NS = "http://www.w3.org/2000/svg";

  const $ = (id) => document.getElementById(id);
  const gallery = $("gallery"), grid = $("grid"), detail = $("detail");

  const el = (name, attrs = {}) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  };

  // 이야기가 차지하는 영역
  function bounds(story) {
    const b = story.blocks;
    const x = Math.min(...b.map((q) => q[1])), y = Math.min(...b.map((q) => q[2]));
    return {
      x, y,
      w: Math.max(...b.map((q) => q[1] + q[3])) - x,
      h: Math.max(...b.map((q) => q[2] + q[3])) - y,
    };
  }

  // 썸네일: 글자 없이 형태만 SVG로 그림
  function drawThumb(story) {
    const { x, y, w, h } = bounds(story);
    const side = Math.max(THUMB_BOX, w, h);
    const svg = el("svg", {
      viewBox: `${x - (side - w) / 2} ${y} ${side} ${side}`,   // 상단 끝 기준 정렬
      "aria-hidden": "true",
    });
    story.blocks.forEach(([cat, bx, by, s]) => {
      svg.appendChild(el("rect", { x: bx, y: by, width: s, height: s, fill: COLORS[cat].bg }));
    });
    return svg;
  }

  /* ---------- 상세 조형물: 이전 형태에서 다음 형태로 변형 ---------- */

  // 모든 이야기가 같은 좌표판을 써야 블록이 곧게 이동함 (오른쪽 위 기준 정렬)
  const BOARD_W = Math.max(...STORIES.map((s) => bounds(s).w));
  const BOARD_H = Math.max(...STORIES.map((s) => bounds(s).h));
  const T_SIZE = 300;        // 크기·색 변경 (ms)
  const T_MOVE = 440;        // 가로 또는 세로 한 번 이동 (ms)
  const STAGGER = 40;        // 블록 사이 시차 (ms)
  const EASE = Common.EASE;

  const shape = $("shape");
  shape.style.setProperty("--ar", BOARD_W / BOARD_H);
  shape.style.setProperty("--bw", BOARD_W);

  let pieces = [];           // 지금 화면에 있는 블록 { el, cat, x, y, s }
  let timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  const pct = (v, total) => `${(v / total) * 100}%`;
  // 면(face)은 가장 큰 블록(276) 크기로 그려두고 scale로 크기를 바꿈 → GPU만 사용
  const FACE = 276;
  shape.style.setProperty("--face", `${(FACE / BOARD_W) * 100}cqw`);
  const setSize = (p) => {
    p.face.style.scale = p.s / FACE;
    p.face.style.backgroundColor = COLORS[p.cat].bg;
    p.face.style.color = COLORS[p.cat].fg;
  };
  const setPos = (p) => {
    p.el.style.translate = `${(p.x / BOARD_W) * 100}cqw 0px`;
    p.el.style.transform = `translateY(${(p.y / BOARD_W) * 100}cqw)`;
  };
  const setLabel = (p, label) => {
    p.face.firstChild.textContent = label;
  };

  function createPiece(q) {
    const node = document.createElement("div");
    node.className = "shape__piece";
    node.innerHTML = '<span class="face"><span class="block-label"></span></span>';
    shape.appendChild(node);
    return { ...q, el: node, face: node.firstChild };
  }

  // 이전 블록과 새 블록 짝짓기: 같은 분류끼리 먼저, 그중 크기가 비슷한 것끼리
  function pair(olds, news) {
    const free = new Set(olds), result = new Map();
    for (const sameCategory of [true, false]) {
      for (const q of [...news].sort((a, b) => b.s - a.s)) {
        if (result.has(q)) continue;
        const best = [...free]
          .filter((p) => !sameCategory || p.cat === q.cat)
          .sort((a, b) => Math.abs(a.s - q.s) - Math.abs(b.s - q.s))[0];
        if (best) { result.set(q, best); free.delete(best); }
      }
    }
    return { result, leftover: [...free] };
  }

  function showShape(story, animate) {
    const { x: x0, y: y0, w } = bounds(story);
    const news = story.blocks.map(([cat, x, y, s, label]) =>
      ({ cat, x: x - x0 + BOARD_W - w, y: y - y0, s, label }));
    highlight(null);
    shape.setAttribute("aria-label", "키워드: " + news.map((q) => q.label.replace("\n", " ")).join(", "));

    timers.forEach(clearTimeout);
    timers = [];

    if (!animate) {
      shape.replaceChildren();
      shape.classList.remove("is-morphing");
      pieces = news.map((q) => {
        const p = createPiece(q);
        setSize(p); setPos(p); setLabel(p, q.label);
        return p;
      });
      pieces.forEach((p, i) => (p.el.dataset.i = i));
      return;
    }

    // 도중에 다시 눌러 남은, 사라지던 블록 정리
    const current = new Set(pieces.map((p) => p.el));
    [...shape.children].forEach((n) => { if (!current.has(n)) n.remove(); });

    const { result, leftover } = pair(pieces, news);
    shape.classList.add("is-morphing");          // 글씨는 잠시 숨김

    pieces = news.map((q, i) => {
      let p = result.get(q);
      const born = !p;
      if (born) {
        // 새로 생기는 블록: 도착할 자리에서 크기 0부터 자람
        p = createPiece({ ...q, s: 0 });
        setSize(p); setPos(p);
        p.el.offsetWidth;
      }
      Object.assign(p, { cat: q.cat, x: q.x, y: q.y, s: q.s });
      p.el.dataset.i = i;

      // 크기·색 → 한 축 이동 → 다른 축 이동 (대각선 이동 없음)
      const delay = i * STAGGER;
      const xFirst = Math.random() < 0.5;
      const size = `${T_SIZE}ms ${EASE} ${delay}ms`;
      p.face.style.transition = [`scale ${size}`, `background-color ${size}`, `color ${size}`].join(", ");
      p.el.style.transition = [
        `translate ${T_MOVE}ms ${EASE} ${delay + T_SIZE + (xFirst ? 0 : T_MOVE)}ms`,
        `transform ${T_MOVE}ms ${EASE} ${delay + T_SIZE + (xFirst ? T_MOVE : 0)}ms`,
      ].join(", ");
      setSize(p); setPos(p);

      later(() => setLabel(p, q.label), born ? 0 : 160);   // 숨겨진 뒤에 글자 교체
      return p;
    });

    // 남는 블록은 줄어들며 사라짐
    leftover.forEach((p) => {
      delete p.el.dataset.i;
      p.face.style.transition = `scale ${T_SIZE}ms ${EASE}`;
      p.face.style.scale = 0;
      later(() => p.el.remove(), T_SIZE + 50);
    });

    const total = T_SIZE + T_MOVE * 2 + STAGGER * (news.length - 1);
    later(() => {
      shape.classList.remove("is-morphing");
      pieces.forEach((p) => (p.el.style.transition = p.face.style.transition = ""));
    }, total);
  }

  function buildGallery() {
    grid.replaceChildren(...STORIES.map((story) => {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.className = "thumb";
      a.href = `#${story.id}`;
      a.setAttribute("aria-label", story.title);
      a.appendChild(drawThumb(story));
      li.appendChild(a);
      return li;
    }));
  }

  // 본문에서 각 블록의 단서를 찾아 밑줄 표시 (data-i = 블록 순서)
  function fillWithClues(node, story, text) {
    const found = story.blocks
      .map((b, i) => ({ i, cat: b[0], clue: b[5], at: b[5] ? text.indexOf(b[5]) : -1 }))
      .filter((f) => f.at >= 0)
      .sort((a, b) => a.at - b.at);
    let from = 0;
    for (const f of found) {
      if (f.at < from) continue;                // 겹치는 단서는 건너뜀
      const term = document.createElement("span");
      term.className = "term";
      term.tabIndex = 0;
      term.dataset.cat = f.cat;
      term.dataset.i = f.i;
      term.textContent = f.clue;
      node.append(text.slice(from, f.at), term);
      from = f.at + f.clue.length;
    }
    node.append(text.slice(from));
  }

  // 같은 번호의 블록과 단서를 함께 강조 (i = null 이면 해제)
  let focused = null;
  function highlight(i) {
    if (i === focused) return;                 // 대상이 바뀔 때만 갱신
    focused = i;
    shape.classList.toggle("has-focus", i !== null);
    pieces.forEach((p) => p.el.classList.toggle("is-on", p.el.dataset.i === i));
    $("text").querySelectorAll(".term").forEach((t) => t.classList.toggle("is-on", t.dataset.i === i));
  }
  for (const [root, selector] of [[shape, ".shape__piece"], [$("text"), ".term"]]) {
    const pick = (e) => {
      const hit = e.target.closest(selector);
      highlight(hit?.dataset.i ?? null);
    };
    root.addEventListener("pointerover", pick);
    root.addEventListener("click", pick);
    root.addEventListener("focusin", pick);
    root.addEventListener("pointerleave", () => highlight(null));
    root.addEventListener("focusout", () => highlight(null));
  }

  function showDetail(index, animate) {
    const story = STORIES[index];
    $("title").textContent = story.title;

    $("text").replaceChildren(...FIELDS.flatMap(([key, name]) => {
      const dt = document.createElement("dt");
      dt.textContent = name;
      const dd = document.createElement("dd");
      fillWithClues(dd, story, story.text[key]);
      return [dt, dd];
    }));

    showShape(story, animate);

    const n = STORIES.length;
    $("prev").href = `#${STORIES[(index - 1 + n) % n].id}`;
    $("next").href = `#${STORIES[(index + 1) % n].id}`;
  }

  // 조형물이 시작하는 높이를 알려줘서, 남은 화면 높이에 맞춰지게 함
  function fitShape() {
    const top = shape.getBoundingClientRect().top + window.scrollY;
    detail.style.setProperty("--shape-top", `${top}px`);
  }
  let fitFrame = 0;
  window.addEventListener("resize", () => {
    fitFrame ||= requestAnimationFrame(() => {
      fitFrame = 0;
      if (!detail.hidden) fitShape();
    });
  });

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let galleryScroll = 0;
  function route() {
    const id = decodeURIComponent(location.hash.slice(1));
    const index = STORIES.findIndex((s) => s.id === id);
    const open = index >= 0;

    // 상세에서 상세로 넘어갈 때만 조형물을 변형 (처음 열 때는 바로 표시)
    const morph = open && !detail.hidden && !reduceMotion;
    if (open && !gallery.hidden) galleryScroll = window.scrollY;
    gallery.hidden = open;
    detail.hidden = !open;

    if (open) {
      showDetail(index, morph);
      document.title = `${STORIES[index].title} — 폐급 조립 설명서`;
      window.scrollTo(0, 0);
      fitShape();
      $("title").focus({ preventScroll: true });
    } else {
      document.title = "조립된 이야기들 — 폐급 조립 설명서";
      window.scrollTo(0, galleryScroll);   // 보던 위치로 복귀
    }
  }

  // 이전/다음: 글은 위아래로 밀려나며 교체, 조형물은 제자리에서 변형 (dir: 1 = 다음, -1 = 이전)
  const SLIDE = 550;
  let sliding = false;

  async function slide(dir) {
    const hash = $(dir > 0 ? "next" : "prev").hash;
    if (sliding || hash === location.hash) return;
    sliding = true;

    // 지금 글의 복사본이 밖으로 나감
    const slots = [...detail.querySelectorAll(".slot")].map((slot) => {
      const body = slot.firstElementChild;
      const old = body.cloneNode(true);
      old.classList.add("is-leaving");
      old.setAttribute("aria-hidden", "true");
      old.removeAttribute("id");
      return { slot, body, old, height: slot.offsetHeight };
    });

    history.pushState(null, "", hash);
    route();                                   // 원래 요소에는 새 이야기를 채움

    if (!reduceMotion) {
      const timing = { duration: SLIDE, easing: EASE, fill: "both" };
      await Promise.all(slots.flatMap(({ slot, body, old, height }) => {
        slot.style.minHeight = `${height}px`;  // 이전 글이 잘리지 않게
        slot.appendChild(old);
        const out = old.animate([
          { transform: "translateY(0)", opacity: 1 },
          { transform: `translateY(${-100 * dir}%)`, opacity: 0 }], timing);
        const into = body.animate([
          { transform: `translateY(${100 * dir}%)`, opacity: 0 },
          { transform: "translateY(0)", opacity: 1 }], timing);
        return [out.finished, into.finished.then(() => {
          into.cancel();
          old.remove();
          slot.style.minHeight = "";
        })];
      }));
    }
    sliding = false;
  }

  for (const [id, dir] of [["prev", -1], ["next", 1]]) {
    $(id).addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();                      // 블록 전환 대신 슬라이드
      slide(dir);
    });
  }

  // 위아래 넘기기: 위로 밀면(아래로 스크롤) 다음, 아래로 밀면(위로 스크롤) 이전
  const SWIPE = 60;          // 넘어가는 최소 거리 (px)
  const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  const atTop = () => window.scrollY <= 0;

  // 1) 터치: 페이지 끝에서 더 밀면 넘어감 (시작할 때 끝에 있었던 경우만)
  let touch = null;
  window.addEventListener("touchstart", (e) => {
    if (detail.hidden || e.touches.length !== 1) { touch = null; return; }
    touch = { y: e.touches[0].clientY, x: e.touches[0].clientX, top: atTop(), bottom: atBottom() };
  }, { passive: true });
  window.addEventListener("touchend", (e) => {
    if (!touch || detail.hidden) return;
    const t = e.changedTouches[0], dy = t.clientY - touch.y, dx = t.clientX - touch.x;
    const { top, bottom } = touch;
    touch = null;
    if (Math.abs(dy) < SWIPE || Math.abs(dy) < Math.abs(dx) * 1.5) return;
    if (dy < 0 && bottom) slide(1);
    else if (dy > 0 && top) slide(-1);
  }, { passive: true });
  window.addEventListener("touchcancel", () => (touch = null));

  // 2) 마우스: 조형물 위에서 위아래로 끌기
  let start = null;
  detail.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !e.target.closest(".detail__shape")) return;
    start = { x: e.clientX, y: e.clientY };
    e.preventDefault();
  });
  window.addEventListener("pointerup", (e) => {
    if (!start) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    start = null;
    if (!detail.hidden && Math.abs(dy) > SWIPE && Math.abs(dy) > Math.abs(dx) * 1.5) slide(dy < 0 ? 1 : -1);
  });
  window.addEventListener("pointercancel", () => (start = null));

  // 3) 휠·트랙패드: 페이지 끝에서 더 굴리면 다음(아래) · 이전(위) 이야기
  //    글이 길어 스크롤이 필요하면 끝까지 읽은 뒤에 넘어감. 한 번 굴리는 동안 한 장만
  let vLocked = false, vIdle;
  window.addEventListener("wheel", (e) => {
    if (detail.hidden || e.ctrlKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); return; }  // 좌우 제스처(뒤로가기) 방지
    const dir = e.deltaY > 0 ? 1 : -1;
    if (dir > 0 ? !atBottom() : !atTop()) { clearTimeout(vIdle); vLocked = true; vIdle = setTimeout(() => (vLocked = false), 220); return; }
    e.preventDefault();                       // 끝에서는 페이지가 당겨지지 않고 글만 교체
    clearTimeout(vIdle);
    vIdle = setTimeout(() => (vLocked = false), 220);
    if (vLocked) return;
    vLocked = true;
    slide(dir);
  }, { passive: false });

  $("next-cue").addEventListener("click", () => slide(1));

  window.addEventListener("hashchange", route);
  window.addEventListener("keydown", (e) => {
    if (detail.hidden || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") Transition.go("#");
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") slide(-1);
    if (e.key === "ArrowRight" || e.key === "ArrowDown") slide(1);
  });

  buildGallery();
  route();
})();
