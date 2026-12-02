/* =========================================================
   조립 설명서
   ---------------------------------------------------------
   stories-data.js 에 기록된 이야기 하나를 그대로 사용해
   1 기록 → 2 해체 → 3 색상 → 4 크기 → 5 위치 → 6 조립 으로 변환.
   (무작위 조립 규칙은 쓰지 않음. 크기·좌표 모두 기록된 값)
   ========================================================= */

(() => {
  "use strict";

  const STORY_ID = "trash-bin";
  // 원문에서 키워드를 꺼낸 위치. keyword는 stories-data.js의 블록 글자와 같아야 함 (원문 순서대로)
  const EXTRACT = [
    { keyword: "바쁘다\n바빠",   field: "context", phrase: "평소보다 일이 많았다" },
    { keyword: "이걸\n까먹네",   field: "action",  phrase: "까먹은 채 자리에 앉았다" },
    { keyword: "남겨진\n쓰레기", field: "result",  phrase: "직원분들의 쓰레기통은 한 달 동안 비워지지 않으니" },
    { keyword: "조교님의\n지적", field: "result",  phrase: "앞으로 신경 써달라고 말씀해주셨다" },
    { keyword: "수습\n실패",     field: "result",  phrase: "하게 해달라고 부탁드렸으나 조교님은 괜찮으니 기억해 달라고 하셨다" },
    { keyword: "부끄러움",       field: "emotion", phrase: "부끄럽고 수치스러웠다" },
  ];
  const FIELDS = [["context", "상황/맥락"], ["action", "구체적 행동"], ["result", "결과"], ["emotion", "감정"]];
  const CATS = Common.CATS;
  const NEUTRAL = { bg: "#DDE0E4", fg: "#181818" };

  const T_SIZE = 350, T_MOVE = 520, STAGGER = 70, T_SCALE = 750;
  const HOVER = "background-color .15s ease, color .15s ease";   // 문장과 모듈 공통
  const EASE = Common.EASE;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (id) => document.getElementById(id);
  const canvas = $("canvas"), record = $("record"), axes = $("axes");
  const steps = [...document.querySelectorAll(".step")];
  const progress = [...$("progress").children];

  const story = STORIES.find((s) => s.id === STORY_ID);

  /* ---------- 원문 ---------- */

  for (const [key, name] of FIELDS) {
    const label = document.createElement("b");
    label.textContent = name;
    const p = document.createElement("p");
    let rest = story.text[key];
    EXTRACT.forEach((x, i) => {
      if (x.field !== key) return;
      const at = rest.indexOf(x.phrase);
      if (at < 0) return;
      p.append(rest.slice(0, at));
      const mark = document.createElement("mark");
      mark.dataset.i = i;
      mark.textContent = x.phrase;
      p.append(mark);
      rest = rest.slice(at + x.phrase.length);
    });
    p.append(rest);
    record.append(label, p);
  }
  const marks = EXTRACT.map((_, i) => record.querySelector(`mark[data-i="${i}"]`));

  /* ---------- 모듈 ---------- */

  const modules = EXTRACT.map((x) => {
    const [cat, bx, by, s] = story.blocks.find((b) => b[4] === x.keyword);
    const el = document.createElement("div");
    el.className = "module";
    el.innerHTML = '<span class="face"><span class="block-label"></span></span>';
    el.querySelector(".block-label").textContent = x.keyword;
    canvas.append(el);
    return { el, face: el.firstChild, cat, x: bx, y: by, s };
  });
  // 조형물의 크기와, 크기순 배열
  const shapeW = Math.max(...modules.map((m) => m.x + m.s));
  const shapeH = Math.max(...modules.map((m) => m.y + m.s));
  const bySize = [...modules].sort((a, b) => b.s - a.s);

  /* ---------- 단계별 배치 ---------- */

  const isNarrow = (view) => view.W < 600;

  // 3~6단계는 700 × 700 좌표판을 화면에 맞춰 사용
  function board({ W, H }) {
    const k = Math.min(W, H) / 700;
    const ox = (W - 700 * k) / 2, oy = (H - 700 * k) / 2;
    return { k, at: (x, y, s) => ({ x: ox + x * k, y: oy + y * k, s: s * k }) };
  }

  // 원문 속 문장의 위치
  function phraseRect(i, base) {
    const rects = marks[i].getClientRects();
    const r = rects[rects.length - 1];
    return { left: r.left - base.left, right: r.right - base.left, top: r.top - base.top, bottom: r.bottom - base.top, w: r.width, h: r.height };
  }

  // 2단계 모듈 자리: 넓으면 오른쪽 세로 한 줄, 좁으면 원문 아래 가로 한 줄
  function slot(i, view) {
    const { W, H } = view, n = modules.length;
    if (isNarrow(view)) {
      const gap = 6, s = Math.min((W - gap * (n - 1)) / n, 64);
      const y = Math.min(record.offsetHeight + 14, H - s);
      return { x: (W - (s * n + gap * (n - 1))) / 2 + i * (s + gap), y, s };
    }
    const gap = 10, s = Math.min((H - gap * (n - 1)) / n, W * 0.2);
    return { x: W - s, y: i * (s + gap), s };
  }

  function layout(step, i, view) {
    const m = modules[i];
    if (step === 1) {
      const r = phraseRect(i, view.base ||= canvas.getBoundingClientRect()), s = r.h;
      return { x: r.right - s, y: r.top, s, hidden: true, color: NEUTRAL };
    }
    if (step === 2) return { ...slot(i, view), color: NEUTRAL };

    const b = board(view), color = CATS[m.cat];
    if (step === 3) {
      const x = 28 + (i % 3) * 230, y = 120 + Math.floor(i / 3) * 280;
      return { ...b.at(x, y, 184), color };
    }
    if (step === 4) {
      // 큰 것부터 두 줄, 아랫선 맞춤
      const rank = bySize.indexOf(m), row = Math.floor(rank / 3);
      const group = bySize.slice(row * 3, row * 3 + 3), gap = 46;
      const width = group.reduce((sum, q) => sum + q.s, 0) + gap * (group.length - 1);
      const before = group.slice(0, rank % 3).reduce((sum, q) => sum + q.s + gap, 0);
      const baseline = row === 0 ? 360 : 616;
      return { ...b.at((700 - width) / 2 + before, baseline - m.s, m.s), color };
    }
    if (step === 5) {
      const f = 0.9;
      return { ...b.at(130 + m.x * f, 60 + m.y * f, m.s * f), color };
    }
    const f = Math.min(680 / shapeW, 680 / shapeH);
    return { ...b.at((700 - shapeW * f) / 2 + m.x * f, (700 - shapeH * f) / 2 + m.y * f, m.s * f), color };
  }

  const axisNodes = new Map([...axes.children].map((node) => [`.${node.className}`, node]));
  function drawAxes(view) {
    const { at, k } = board(view);
    const put = (sel, x, y, extra = {}) => {
      const p = at(x, y, 0), node = axisNodes.get(sel);
      Object.assign(node.style, { left: `${p.x}px`, top: `${p.y}px` }, extra);
    };
    const bottom = 60 + shapeH * 0.9 + 18, left = 110, right = 130 + shapeW * 0.9;
    put(".axes__y", left, 40, { height: `${(bottom - 40) * k}px` });
    put(".axes__x", left, bottom, { width: `${(right - left) * k}px` });
    put(".axes__now", left - 14, 40, { transform: "translateX(-100%)" });
    put(".axes__then", left - 14, bottom, { transform: "translate(-100%, -100%)" });
    put(".axes__near", left, bottom + 14);
    put(".axes__far", right, bottom + 14, { transform: "translateX(-100%)" });
  }

  /* ---------- 적용 ---------- */

  // 데스크탑은 화면이 고정되고 스크롤한 거리(한 화면 = 한 단계)로 단계를 정함
  const desktop = window.matchMedia("(min-width: 861px)");

  let current = 0;
  // 진행 바 모듈 색 (이웃한 색이 겹치지 않는 순서)
  const STEP_COLORS = [CATS.emotion, CATS.action, CATS.reaction, CATS.result, CATS.context, CATS.emotion];
  const cue = $("next-cue");
  let timers = [];

  function apply(step, animate) {
    const from = current;
    current = step;
    timers.forEach(clearTimeout);
    timers = [];
    animate = animate && !reduceMotion;
    // 필요한 크기·위치를 먼저 모두 읽고, 그다음에 한꺼번에 씀 (레이아웃 재계산 최소화)
    const view = { W: canvas.clientWidth, H: canvas.clientHeight };
    // 좁은 화면: 2단계 모듈이 화면 아래쪽에 한 줄로 있어서, 커질 때 아래로 자라면 화면 밖으로 넘침
    // → 아랫변을 기준으로 위로 자라게 함
    growUp = isNarrow(view);
    canvas.classList.toggle("is-grow-up", growUp);
    const targets = modules.map((_, i) => layout(step, i, view));
    // 해체 애니메이션의 출발점 (원문 속 문장 자리)
    const starts = step === 2 && from === 1 && animate ? modules.map((_, i) => layout(1, i, view)) : null;
    if (!animate || !faceSize) setFaceSize(view);

    canvas.dataset.step = step;
    steps.forEach((s, i) => s.classList.toggle("is-active", i === step - 1));
    steps[0].parentElement.style.setProperty("--cur", step - 1);
    // 데스크탑에서는 창 밖에 있는 설명의 버튼이 선택되지 않게
    steps.forEach((s, i) => (s.inert = desktop.matches && i !== step - 1));
    progress.forEach((li, i) => {
      li.firstElementChild.toggleAttribute("aria-current", i === step - 1);
    });
    highlight(-1);
    cue.hidden = step >= steps.length;          // 마지막 단계에서는 안내를 숨김
    drawAxes(view);

    // 진행 바: 단계마다 정해진 색의 블록 탭. 지나온 단계는 채워지고, 지금 단계는 위로 솟음
    progress.forEach((li, i) => {
      const tab = li.firstElementChild, c = STEP_COLORS[i % STEP_COLORS.length];
      tab.style.setProperty("--c", c.bg);
      tab.style.setProperty("--fg", c.fg);
      tab.classList.toggle("is-done", i < step - 1);
      tab.classList.toggle("is-on", i === step - 1);
    });

    // 해체: 문장 자리에서 출발해야 하므로 먼저 그 위치에 둠
    if (starts) {
      modules.forEach((m, i) => place(m, starts[i], null));
      canvas.offsetWidth;
    }

    // 위치 ↔ 조립: 형태는 그대로 두고 통째로 커지거나 작아짐
    const asOne = (from === 5 && step === 6) || (from === 6 && step === 5);
    const stagger = step === 2 ? 160 : STAGGER;
    modules.forEach((m, i) => {
      let timing = null;
      if (animate && asOne) {
        // 모든 블록이 같은 시간·같은 속도로 변해야 한 덩어리로 보임
        const all = `${T_SCALE}ms ${EASE}`;
        timing = { box: `translate ${all}, transform ${all}`, face: `scale ${all}, ${HOVER}` };
      } else if (animate) {
        // 크기·색 → 가로 이동 → 세로 이동 (직각으로만)
        const delay = i * stagger;
        const size = `${T_SIZE}ms ${EASE} ${delay}ms`;
        // 2단계는 색이 바뀌지 않으므로 지연 없이 (올렸을 때 문장과 동시에 반응)
        const paint = step === 2 ? [HOVER] : [`background-color ${size}`, `color ${size}`];
        timing = {
          box: [
            `translate ${T_MOVE}ms ${EASE} ${delay + T_SIZE}ms`,
            `transform ${T_MOVE}ms ${EASE} ${delay + T_SIZE + T_MOVE}ms`,
            `opacity 200ms ease ${delay}ms`,
          ].join(", "),
          face: [`scale ${size}`, ...paint].join(", "),
        };
      }
      place(m, targets[i], timing);
    });

    const total = !animate ? 0 : asOne ? T_SCALE : T_SIZE + T_MOVE * 2 + stagger * (modules.length - 1);
    const after = () => {
      // 이동이 끝나면 블록마다 달랐던 지연을 없앰
      canvas.offsetWidth;                // 바뀐 색을 먼저 적용한 뒤에 hover 전환을 켬
      modules.forEach((m) => {
        m.el.style.transition = "none";
        m.face.style.transition = HOVER;
      });
    };
    if (total) timers.push(setTimeout(after, total));
    else after();
  }

  // 면(face)은 넉넉한 크기로 그려두고 scale로 크기를 바꿈 → GPU만 사용
  let faceSize = 0;
  let growUp = false;
  function setFaceSize({ W, H }) {
    faceSize = Math.ceil(Math.max(W, H) * 0.5);
    canvas.style.setProperty("--face", `${faceSize}px`);
  }

  function place(m, t, timing) {
    const s = m.el.style, f = m.face.style;
    s.transition = timing ? timing.box : "none";
    f.transition = timing ? timing.face : "none";
    f.scale = t.s / faceSize;
    s.translate = `${t.x}px 0px`;
    // 위로 자랄 때는 면의 아래쪽 모서리가 기준이므로, 면 전체 높이만큼 위로 올려서 같은 자리에 맞춤
    s.transform = `translateY(${growUp ? t.y + t.s - faceSize : t.y}px)`;
    f.backgroundColor = t.color.bg;
    f.color = t.color.fg;
    s.opacity = t.hidden ? 0 : 1;
  }

  /* ---------- 상호작용 ---------- */

  function highlight(i) {
    marks.forEach((n, j) => n.classList.toggle("is-on", i === j));
    modules.forEach((m, j) => m.el.classList.toggle("is-on", i === j));
  }
  modules.forEach((m, i) => {
    for (const node of [m.el, marks[i]]) {
      node.addEventListener("pointerenter", () => { if (current === 2) highlight(i); });
      node.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") highlight(-1); });
      node.addEventListener("click", () => { if (current === 2) highlight(i); });
    }
  });

  $("replay").addEventListener("click", () => {
    if (current !== 2) return;
    apply(1, false);
    canvas.offsetWidth;
    apply(2, true);
  });

  const screens = [...document.querySelectorAll(".manual__scroll i")];
  const screenH = () => screens[0].offsetHeight;

  const goTo = (i) => {
    const behavior = reduceMotion ? "auto" : "smooth";
    if (desktop.matches) window.scrollTo({ top: i * screenH(), behavior });
    else if (i === 0) window.scrollTo({ top: 0, behavior });
    else steps[i].scrollIntoView({ behavior, block: "start" });
  };
  progress.forEach((li, i) => li.firstElementChild.addEventListener("click", () => goTo(i)));
  cue.addEventListener("click", () => goTo(current));   // current 는 1부터 → 다음 단계의 0부터 센 번호
  $("restart").addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" }));

  /* ---------- 마우스 휠: 한 번 굴리면 한 단계 ----------
     트랙패드와 터치는 CSS 스크롤 스냅을 그대로 사용 */

  const root = document.documentElement;
  let gliding = false, lastWheel = 0, isMouse = false;

  // 걸리는 위치: 단계마다 한 화면씩
  const stops = () => screens.map((_, i) => Math.min(i * screenH(), root.scrollHeight - window.innerHeight));

  function glide(to) {
    gliding = true;
    const from = window.scrollY, start = performance.now(), duration = 700;
    root.style.scrollSnapType = "none";          // 움직이는 동안 스냅과 충돌하지 않게
    const frame = (now) => {
      const t = Math.min(1, (now - start) / duration);
      window.scrollTo(0, from + (to - from) * Common.ease(t));
      if (t < 1) return requestAnimationFrame(frame);
      root.style.scrollSnapType = "";
      gliding = false;
    };
    requestAnimationFrame(frame);
  }

  window.addEventListener("wheel", (e) => {
    if (window.innerWidth <= 860 || reduceMotion || e.ctrlKey) return;
    // 연속된 입력의 첫 번째 값으로 장치를 판단: 마우스 휠은 120 단위(또는 줄 단위)
    if (e.timeStamp - lastWheel > 200) {
      const notch = Math.abs(e.wheelDeltaY || 0);
      isMouse = e.deltaMode !== 0 || (e.deltaX === 0 && notch >= 120 && notch % 120 === 0);
    }
    lastWheel = e.timeStamp;
    if (!isMouse && !gliding) return;
    e.preventDefault();
    if (gliding || !e.deltaY) return;
    const y = window.scrollY, list = stops();
    const to = e.deltaY > 0 ? list.find((v) => v > y + 4) : list.filter((v) => v < y - 4).pop();
    if (to !== undefined) glide(to);
  }, { passive: false });

  desktop.addEventListener("change", () => apply(current, false));

  /* ---------- 스크롤 ---------- */

  // 데스크탑: 스크롤한 화면 수 / 모바일: 설명의 윗부분이 기준선을 넘으면 그 단계로
  const headings = steps.map((s) => s.querySelector("h2"));
  function stepFromScroll() {
    if (desktop.matches) {
      return Math.max(1, Math.min(steps.length, Math.round(window.scrollY / screenH()) + 1));
    }
    const line = window.innerHeight * 0.82;
    let step = 1;
    headings.forEach((h, i) => {
      if (i && h.getBoundingClientRect().top < line) step = i + 1;
    });
    return step;
  }

  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      const step = stepFromScroll();
      if (step !== current) apply(step, true);
    });
  }, { passive: true });

  // 크기가 실제로 달라졌을 때만 다시 배치 (ResizeObserver는 프레임당 최대 한 번 호출됨)
  let canvasSize = `${canvas.clientWidth}x${canvas.clientHeight}`;
  new ResizeObserver(() => {
    const size = `${canvas.clientWidth}x${canvas.clientHeight}`;
    if (size === canvasSize) return;
    canvasSize = size;
    apply(current || stepFromScroll(), false);
  }).observe(canvas);
  apply(stepFromScroll(), false);
  BlockLabel.ready.then(() => apply(current, false));
})();
