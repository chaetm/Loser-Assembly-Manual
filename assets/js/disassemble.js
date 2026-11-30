/* =========================================================
   다시 해체하기
   ---------------------------------------------------------
   stories-data.js 의 모든 이야기에서 블록을 떼어 내
   조립 · 색상 · 크기 · 위치 · 시간 기준으로 다시 늘어놓고,
   기준마다 주요 수치 → 해석을 보여줌.
   (수치와 해석 문장은 데이터에서 계산하므로 이야기를 추가해도 자동으로 바뀜)
   움직임 규칙은 다른 페이지와 같음: 크기 → 가로 이동 → 세로 이동
   주소 뒤 #color 처럼 기준을 붙이면 그 기준으로 열림
   ========================================================= */

(() => {
  "use strict";

  const { CATS, EASE } = Common;
  const ORDER = ["context", "action", "reaction", "result", "emotion"];
  const NAMES = {
    context: "상황/맥락", action: "행동/대응", reaction: "타인의 반응", result: "결과/영향", emotion: "감정",
  };
  const MEANS = {
    context: "그 일이 일어난 상황과 조건", action: "내가 한 행동과 판단", reaction: "주변 사람들의 반응과 평가",
    result: "그 일이 남긴 결과와 영향", emotion: "그때 느낀 마음",
  };
  const MAX = 276;                    // 가장 큰 블록의 한 변
  const INSET = 6;                    // 같은 색끼리 붙어도 조각이 보이도록 남기는 틈
  const T_SIZE = 350, T_MOVE = 520;   // 메인과 같은 시간
  // 블록을 이보다 작게 줄이지 않음. 이야기가 많아 한 화면에 안 들어가면 분석 화면 안에서 스크롤
  const minScale = () => (window.innerWidth <= 860 ? 0.14 : 0.22);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = (id) => document.getElementById(id);
  const board = $("board"), layer = $("pieces"), guides = $("guides"), tip = $("tip");
  const modesEl = $("modes"), tabList = modesEl.querySelector("[role=tablist]"), track = modesEl.querySelector(".modes__track i");
  const reading = $("reading");

  /* ---------- 한국어 조사 ---------- */

  // 앞 글자의 받침에 따라 "은/는", "이/가", "을/를", "으로/로" 를 고름
  function josa(word, pair) {
    const code = word.charCodeAt(word.length - 1) - 0xac00;
    const jong = code >= 0 && code < 11172 ? code % 28 : 0;
    const [withBatchim, without] = pair.split("/");
    if (pair === "으로/로") return word + (jong && jong !== 8 ? "으로" : "로");
    return word + (jong ? withBatchim : without);
  }
  const cat = (c, pair) => `<b>${NAMES[c]}</b>${pair ? josa(NAMES[c], pair).slice(NAMES[c].length) : ""}`;
  const pct = (v) => `${Math.round(v * 100)}%`;
  const num = (v) => Math.round(v).toLocaleString("ko-KR");

  /* ---------- 데이터 ---------- */

  const stories = STORIES.map((s, si) => {
    const b = s.blocks;
    const x = Math.min(...b.map((q) => q[1])), y = Math.min(...b.map((q) => q[2]));
    const w = Math.max(...b.map((q) => q[1] + q[3])) - x, h = Math.max(...b.map((q) => q[2] + q[3])) - y;
    return { ...s, si, box: { x, y, w, h } };
  });

  // 일어난 순서 (나이 → 계절)
  const SEASONS = ["봄", "여름", "가을", "겨울"];
  const timeline = [...stories].sort((a, b) =>
    a.when.age - b.when.age || SEASONS.indexOf(a.when.season) - SEASONS.indexOf(b.when.season));

  const pieces = stories.flatMap((st) => st.blocks.map(([c, x, y, s, label, clue]) => ({ cat: c, x, y, s, label, clue, story: st })));

  // 분류별 통계
  const stat = Object.fromEntries(ORDER.map((c) => [c, { count: 0, area: 0, sum: 0, big: 0, cx: 0, cy: 0 }]));
  for (const p of pieces) {
    const t = stat[p.cat], b = p.story.box;
    t.count++; t.area += p.s * p.s; t.sum += p.s;
    if (p.s === MAX) t.big++;
    // 이야기마다 조형물 안에서의 상대 위치 (0 = 왼쪽·위, 1 = 오른쪽·아래)
    t.cx += (p.x + p.s / 2 - b.x) / b.w;
    t.cy += (p.y + p.s / 2 - b.y) / b.h;
  }
  const cats = ORDER.filter((c) => stat[c].count);
  for (const c of cats) {
    const t = stat[c];
    t.avg = t.sum / t.count; t.cx /= t.count; t.cy /= t.count;
  }
  const total = {
    count: pieces.length,
    area: cats.reduce((v, c) => v + stat[c].area, 0),
  };
  // 이야기 하나의 총면적
  const areaOf = (st) => st.blocks.reduce((v, [, , , side]) => v + side * side, 0);
  // key 값이 큰 순서 (asc = true 면 작은 순서)
  const rank = (key, asc = false) => [...cats].sort((a, b) => (asc ? 1 : -1) * (stat[a][key] - stat[b][key]));

  /* ---------- 블록 ---------- */

  pieces.forEach((p, i) => {
    const el = document.createElement("div");
    el.className = "dpiece";
    el.tabIndex = 0;
    el.setAttribute("role", "button");
    el.setAttribute("aria-label", `${p.label.replace("\n", " ")} — ${p.story.title}, ${NAMES[p.cat]}, ${p.s}px`);
    el.innerHTML = '<span class="face"><span class="block-label"></span></span>';
    el.dataset.i = i;
    p.el = el;
    p.face = el.firstChild;
    p.face.firstChild.textContent = p.label;
    p.face.style.backgroundColor = CATS[p.cat].bg;
    p.face.style.color = CATS[p.cat].fg;
    layer.appendChild(el);
  });

  /* ---------- 기준별 배치 (화면 px 로 계산) ---------- */

  // 조각 사이에 틈을 남김
  const inset = (x, y, s, k) => ({ x: x + (INSET / 2) * k, y: y + (INSET / 2) * k, s: Math.max(1, (s - INSET) * k) });

  // 1. 조립: 이야기별 원래 형태를 같은 배율로 나란히
  function layoutOrigin({ W, H }) {
    const CW = Math.max(...stories.map((s) => s.box.w)), CH = Math.max(...stories.map((s) => s.box.h));
    const GAP = 92, CAP = 48, n = stories.length;
    let best = null;
    for (let c = 1; c <= n; c++) {
      const r = Math.ceil(n / c), uw = c * CW + (c - 1) * GAP, uh = r * CH + (r - 1) * GAP;
      const k = Math.min(W / uw, (H - r * CAP) / uh);
      if (!best || k > best.k) best = { c, r, k, uw, uh };
    }
    if (best.k < minScale()) {
      const k = minScale();
      const c = Math.max(1, Math.min(n, Math.floor((W / k + GAP) / (CW + GAP)))), r = Math.ceil(n / c);
      best = { c, r, k, uw: c * CW + (c - 1) * GAP, uh: r * CH + (r - 1) * GAP };
    }
    const { c, r, k, uw, uh } = best;
    const height = uh * k + r * CAP;
    const ox = Math.max(0, (W - uw * k) / 2), oy = Math.max(0, (H - height) / 2);
    const cell = new Map(), g = [];
    stories.forEach((st, i) => {
      const col = i % c, row = Math.floor(i / c);
      const inRow = Math.min(c, n - row * c);                 // 마지막 줄은 가운데로
      const shift = ((c - inRow) * (CW + GAP) * k) / 2;
      const x = ox + shift + col * (CW + GAP) * k + ((CW - st.box.w) / 2) * k;
      const y = oy + row * ((CH + GAP) * k + CAP) + (CH - st.box.h) * k;   // 아랫선 맞춤
      cell.set(st, { x, y });
      g.push({ type: "text", x, y: y + st.box.h * k + 8, text: st.title, href: `stories.html#${st.id}` });
      g.push({ type: "text", cls: "sub", x, y: y + st.box.h * k + 27, text: `${num(areaOf(st))}px²` });
    });
    const items = pieces.map((p) => {
      const o = cell.get(p.story);
      return { x: o.x + (p.x - p.story.box.x) * k, y: o.y + (p.y - p.story.box.y) * k, s: p.s * k };
    });
    return { items, guides: g, w: uw * k, h: height };
  }

  // 2. 색상: 실제 크기 그대로, 분류별로 같은 폭(276)의 기둥에 빈틈없이 쌓음 → 기둥 높이 = 면적
  //    기둥 아래에 개수와 면적 비율을 함께 표시
  function layoutColor({ W, H }) {
    const U = 46, COLS = MAX / U, GAP = 92, CAP = 56;
    const spot = new Map(), height = {};
    for (const c of cats) {
      const sky = Array(COLS).fill(0);                       // 칸마다 쌓인 높이
      for (const p of pieces.filter((q) => q.cat === c).sort((a, b) => b.s - a.s)) {
        const n = p.s / U;
        let at = 0, low = Infinity;
        for (let x = 0; x + n <= COLS; x++) {
          const top = Math.max(...sky.slice(x, x + n));
          if (top < low) { low = top; at = x; }
        }
        for (let x = at; x < at + n; x++) sky[x] = low + n;
        spot.set(p, { gx: at, gy: low, n });
      }
      height[c] = Math.max(...sky);
    }
    const uw = cats.length * MAX + (cats.length - 1) * GAP, uh = Math.max(...Object.values(height)) * U;
    const k = Math.max(minScale(), Math.min(W / uw, (H - CAP) / uh));
    const ox = Math.max(0, (W - uw * k) / 2), base = Math.max(0, (H - CAP - uh * k) / 2) + uh * k;
    const g = cats.flatMap((c, ci) => {
      const x = ox + (ci * (MAX + GAP) + MAX / 2) * k;
      return [
        { type: "text", cls: "num", x, y: base + 10, align: "c", text: `${stat[c].count}개` },
        { type: "text", cls: "sub", x, y: base + 36, align: "c", text: `면적 ${pct(stat[c].area / total.area)}` },
      ];
    });
    const items = pieces.map((p) => {
      const { gx, gy, n } = spot.get(p), ci = cats.indexOf(p.cat);
      return inset(ox + (ci * (MAX + GAP) + gx * U) * k, base - (gy + n) * U * k, p.s, k);
    });
    // 기둥은 바닥이 기준이므로 넘치면 아래쪽부터 보여줌
    return { items, guides: g, w: uw * k, h: uh * k + CAP, fromBottom: true };
  }

  // 3. 크기: 분류별 한 줄, 큰 것부터 아랫선 맞춤 (조립 설명서 4단계와 같은 방식)
  function layoutSize({ W, H }) {
    const GAP = 46, RIGHT = 120;
    const rows = cats.map((c) => pieces.filter((p) => p.cat === c).sort((a, b) => b.s - a.s));
    const rowW = rows.map((r) => r.reduce((v, p) => v + p.s, 0)), rowH = rows.map((r) => r[0].s);
    const uw = Math.max(...rowW), uh = rowH.reduce((a, b) => a + b, 0) + (rows.length - 1) * GAP;
    const k = Math.max(minScale(), Math.min((W - RIGHT) / uw, H / uh));
    const ox = Math.max(0, (W - (uw * k + RIGHT)) / 2);
    let y = Math.max(0, (H - uh * k) / 2);
    const spot = new Map(), g = [];
    rows.forEach((r, ri) => {
      const base = y + rowH[ri] * k;
      let x = ox;
      for (const p of r) { spot.set(p, inset(x, base - p.s * k, p.s, k)); x += p.s * k; }
      g.push({ type: "text", x: x + 12, y: base, align: "b", text: `평균 ${Math.round(stat[cats[ri]].avg)}px` });
      y = base + GAP * k;
    });
    return { items: pieces.map((p) => spot.get(p)), guides: g, w: uw * k + RIGHT, h: uh * k };
  }

  // 4. 위치: 모든 이야기를 한 좌표판에 겹쳐 놓음 (크기는 줄여서) + 분류별 평균 위치
  function layoutPosition({ W, H }) {
    const P = 1000, F = 0.4, PAD = (MAX * F) / 2, L = 92, B = 48;
    const u = P + PAD * 2, k = Math.min((W - L) / u, (H - B) / u);
    const ox = L + (W - L - u * k) / 2, oy = (H - B - u * k) / 2;
    const at = (cx, cy) => ({ x: ox + (PAD + cx * P) * k, y: oy + (PAD + cy * P) * k });
    const items = pieces.map((p) => {
      const b = p.story.box, s = p.s * F * k;
      const c = at((p.x + p.s / 2 - b.x) / b.w, (p.y + p.s / 2 - b.y) / b.h);
      return { x: c.x - s / 2, y: c.y - s / 2, s, bare: true };   // 겹치므로 글씨 없이 (올리면 보임)
    });
    const side = u * k, bottom = oy + side;
    const g = [
      { type: "line", x: ox - 16, y: oy, w: 2, h: side + 16 },
      { type: "line", x: ox - 16, y: bottom + 14, w: side + 16, h: 2 },
      { type: "text", x: ox - 28, y: oy, align: "r", text: "현재 중요" },
      { type: "text", x: ox - 28, y: bottom, align: "rb", text: "당시 중요" },
      { type: "text", x: ox, y: bottom + 26, text: "익숙한 것" },
      { type: "text", x: ox + side, y: bottom + 26, align: "r", text: "낯선 것" },
      ...cats.map((c) => ({ type: "mark", ...at(stat[c].cx, stat[c].cy), color: CATS[c].bg })),
    ];
    return { items, guides: g, depth: true };
  }

  // 5. 시간: 일어난 순서대로 이야기마다 한 기둥. 블록을 분류 순서로 아래부터 쌓아 구성의 변화를 비교
  function layoutTime({ W, H }) {
    const U = 46, COLS = MAX / U, GAP = 46, CAP = 56;
    const spot = new Map(), heights = [];
    for (const st of timeline) {
      const sky = Array(COLS).fill(0);
      const own = pieces.filter((p) => p.story.si === st.si)
        .sort((a, b) => ORDER.indexOf(a.cat) - ORDER.indexOf(b.cat) || b.s - a.s);
      for (const p of own) {
        const n = p.s / U;
        let at = 0, low = Infinity;
        for (let x = 0; x + n <= COLS; x++) {
          const top = Math.max(...sky.slice(x, x + n));
          if (top < low) { low = top; at = x; }
        }
        for (let x = at; x < at + n; x++) sky[x] = low + n;
        spot.set(p, { gx: at, gy: low });
      }
      heights.push(Math.max(...sky));
    }
    const uw = timeline.length * MAX + (timeline.length - 1) * GAP, uh = Math.max(...heights) * U;
    const k = Math.max(minScale(), Math.min(W / uw, (H - CAP) / uh));
    const ox = Math.max(0, (W - uw * k) / 2), base = Math.max(0, (H - CAP - uh * k) / 2) + uh * k;
    const col = (st) => ox + timeline.findIndex((s) => s.si === st.si) * (MAX + GAP) * k;
    const wide = (MAX + GAP) * k >= 108;                      // 좁으면 제목은 생략
    const g = [
      { type: "line", x: ox, y: base + 8, w: uw * k, h: 2 },
      ...timeline.flatMap((st) => {
        const x = col(st) + (MAX / 2) * k;
        const { age, season } = st.when;
        const list = [{ type: "text", x, y: base + 18, align: "c", text: wide ? `${age}살 ${season}` : `${age}살` }];
        if (wide) list.push({ type: "text", cls: "sub", x, y: base + 36, align: "c", text: st.title, href: `stories.html#${st.id}` });
        return list;
      }),
    ];
    const items = pieces.map((p) => {
      const { gx, gy } = spot.get(p);
      return inset(col(p.story) + gx * U * k, base - gy * U * k - p.s * k, p.s, k);
    });
    return { items, guides: g, w: uw * k, h: uh * k + CAP, fromBottom: true };
  }

  // 한 묶음의 이야기에서 분류가 차지하는 면적 비율
  function shares(list) {
    const own = pieces.filter((p) => list.some((s) => s.si === p.story.si));
    const all = own.reduce((v, p) => v + p.s * p.s, 0);
    const by = Object.fromEntries(cats.map((c) => [c, own.filter((p) => p.cat === c).reduce((v, p) => v + p.s * p.s, 0) / all]));
    return { by, top: [...cats].sort((a, b) => by[b] - by[a])[0] };
  }

  /* ---------- 기준: 수치 · 해석 ---------- */

  const catRows = (value, ratio) => cats.map((c) => ({ cat: c, label: NAMES[c], value: value(c), r: ratio(c) }));
  const best = (list, key) => Math.max(...list.map((c) => stat[c][key]));

  const MODES = [
    {
      id: "origin", tab: "조립", layout: layoutOrigin,
      // 이야기별 총면적과 블록 수
      figs() {
        const max = Math.max(...stories.map(areaOf));
        return stories.map((s) => ({
          story: s, label: s.title, value: `${num(areaOf(s))}px²<small>${s.blocks.length}개</small>`, r: areaOf(s) / max,
        }));
      },
      text() {
        const areas = stories.map(areaOf), max = Math.max(...areas), min = Math.min(...areas);
        // 총면적이 같은 이야기는 함께 적음 (4개 이상이면 2개만 적고 나머지는 개수로)
        const names = (v) => {
          const list = stories.filter((st) => areaOf(st) === v).map((st) => st.title);
          if (list.length > 3) return `${list.slice(0, 2).map((t) => `<b>${t}</b>`).join("·")} 등 ${list.length}개가`;
          const last = list[list.length - 1];
          return list.map((t) => `<b>${t}</b>`).join("·") + josa(last, "이/가").slice(last.length);
        };
        if (max === min) return "모든 이야기의 총면적이 같습니다.";
        return `총면적은 ${names(max)} 가장 크고, ${names(min)} 가장 작습니다.`;
      },
    },
    {
      id: "color", tab: "색상", layout: layoutColor,
      // 개수와 면적을 함께. 막대 길이 = 면적 (오른쪽 기둥 높이와 같음)
      figs: () => catRows((c) => `${stat[c].count}개<small>${num(stat[c].area)}px²</small>`, (c) => stat[c].area / best(cats, "area")),
      text() {
        const ar = rank("area"), cr = rank("count");
        // 개수 순위와 면적 순위가 가장 크게 어긋나는 요소 (d > 0 : 개수에 비해 작게 남음)
        const gap = cats.map((c) => ({ c, d: ar.indexOf(c) - cr.indexOf(c) })).sort((a, b) => b.d - a.d);
        const small = gap[0], large = gap[gap.length - 1];
        let s = ar[0] === cr[0]
          ? `${cat(ar[0], "은/는")} 개수와 면적 모두 가장 큽니다.`
          : `개수는 ${cat(cr[0], "이/가")}, 면적은 ${cat(ar[0], "이/가")} 가장 큽니다.`;
        if (small.d >= 2) s += ` ${cat(small.c, "은/는")} 자주 떠오르지만 작게 남습니다.`;
        if (large.d <= -2) s += ` ${cat(large.c, "은/는")} 드물어도 크게 남습니다.`;
        return s;
      },
    },
    {
      id: "size", tab: "크기", layout: layoutSize,
      figs: () => catRows((c) => `평균 ${Math.round(stat[c].avg)}px<small>최대 ${stat[c].big}개</small>`, (c) => stat[c].avg / best(cats, "avg")),
      text() {
        const r = rank("avg"), top = r[0], low = r[r.length - 1];
        return `판단에 가장 크게 영향을 준 요소는 ${cat(top)}, 가장 작은 요소는 ${cat(low)}입니다.`;
      },
    },
    {
      id: "position", tab: "위치", layout: layoutPosition,
      figs: () => catRows((c) => `현재 ${Math.round((1 - stat[c].cy) * 100)}<small>낯섦 ${Math.round(stat[c].cx * 100)}</small>`, (c) => 1 - stat[c].cy),
      text() {
        const up = rank("cy", true), top = up[0], low = up[up.length - 1];
        return `${cat(top, "은/는")} 지금도 중요하게, ${cat(low, "은/는")} 당시의 일로 남아 있습니다.<br>테두리 사각형은 분류별 평균 위치입니다.`;
      },
    },
    {
      id: "time", tab: "시간", layout: layoutTime,
      // 막대: 그 이야기에서 가장 넓은 자리를 차지한 요소와 비율
      figs: () => timeline.map((s) => {
        const { by, top } = shares([s]);
        return {
          story: s, color: CATS[top].bg, label: `${s.when.age}살 ${s.when.season}`,
          value: `${NAMES[top]}<small>${pct(by[top])}</small>`, r: by[top],
        };
      }),
      text() {
        const teen = timeline.filter((s) => s.when.age < 20), adult = timeline.filter((s) => s.when.age >= 20);
        if (!teen.length || !adult.length) return "일어난 순서대로 쌓으면 구성의 변화가 보입니다.";
        const a = shares(teen), b = shares(adult);
        let s = a.top === b.top
          ? `10대까지도, 20대에도 ${cat(a.top, "이/가")} 가장 큽니다.`
          : `10대까지는 ${cat(a.top, "이/가")}, 20대에는 ${cat(b.top, "이/가")} 가장 큽니다.`;
        // 두 시기 사이에 비중이 가장 크게 달라진 요소
        const diff = (c) => b.by[c] - a.by[c];
        const moved = [...cats].filter((c) => c !== a.top || a.top === b.top).sort((x, y) => Math.abs(diff(y)) - Math.abs(diff(x)))[0];
        s += ` ${cat(moved)}의 비중은 ${pct(a.by[moved])}에서 ${pct(b.by[moved])}로 ${diff(moved) > 0 ? "늘었습니다" : "줄었습니다"}.`;
        return s;
      },
    },
  ];

  /* ---------- 그리기 ---------- */

  let faceSize = 0, current = null, timers = [];

  // 면(face)은 모든 기준 중 가장 큰 블록 크기로 한 번만 그리고 scale로 줄임.
  // 기준이 바뀔 때는 그대로 두고, 화면 크기가 바뀔 때만 다시 정함
  // (도중에 바꾸면 블록이 순간적으로 커지거나 작아짐)
  function setFace(view) {
    faceSize = Math.ceil(Math.max(...MODES.flatMap((m) => m.layout(view).items.map((t) => t.s))));
    board.style.setProperty("--face", `${faceSize}px`);
  }

  function place(p, t, timing) {
    const s = p.el.style, f = p.face.style;
    s.transition = timing ? timing.box : "opacity .25s ease";
    f.transition = timing ? timing.face : "none";
    f.scale = t.s / faceSize;
    s.translate = `${t.x}px 0px`;
    s.transform = `translateY(${t.y}px)`;
    p.t = t;
    p.el.classList.toggle("is-tiny", t.s < 34 || !!t.bare);
  }

  function drawGuides(list) {
    guides.replaceChildren(...list.map((g) => {
      const el = document.createElement("span");
      el.className = `g g--${g.type === "text" ? g.cls || "text" : g.type}`;
      el.style.left = `${g.x}px`;
      el.style.top = `${g.y}px`;
      if (g.type === "line") { el.style.width = `${g.w}px`; el.style.height = `${g.h}px`; }
      if (g.type === "mark") el.style.setProperty("--c", g.color);
      if (g.type === "text") {
        const a = g.align || "";
        el.style.transform = `translate(${a.includes("c") ? "-50%" : a.includes("r") ? "-100%" : "0"}, ${a.includes("b") ? "-100%" : "0"})`;
        if (g.href) {
          const link = document.createElement("a");
          link.href = g.href;
          link.textContent = g.text;
          el.append(link);
        } else el.textContent = g.text;
      }
      return el;
    }));
  }

  // 기준 탭
  let barColor = "";
  const tabs = MODES.map((m, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("role", "tab");
    b.textContent = m.tab;
    b.addEventListener("click", () => go(m.id));
    tabList.appendChild(b);
    return b;
  });
  modesEl.style.setProperty("--n", MODES.length);

  // 기준마다 한 쪽씩 미리 만들어 가로로 이어 둠
  const pages = MODES.map((m, i) => {
    const page = document.createElement("div");
    page.className = "reading__page";
    page.style.setProperty("--i", i);
    const figs = document.createElement("dl");
    figs.className = "figs";
    figs.append(...m.figs().map((f) => {
      const row = document.createElement("div");
      row.className = "fig";
      row.style.setProperty("--c", f.color || (f.cat ? CATS[f.cat].bg : "var(--c-ink)"));
      if (f.cat) row.dataset.cat = f.cat;
      if (f.story) row.dataset.story = f.story.si;
      row.innerHTML = `<dt></dt><dd>${f.value}</dd><i></i>`;
      row.firstChild.textContent = f.label;
      row.r = f.r;
      return row;
    }));
    const text = document.createElement("p");
    text.className = "reading__text";
    text.innerHTML = m.text();
    page.append(figs, text);
    reading.appendChild(page);
    return page;
  });

  function showReading(index, previous) {
    reading.style.setProperty("--cur", index);
    pages.forEach((page, i) => {
      page.inert = i !== index;
      // 지나온 쪽의 막대는 밀려나가는 동안 그대로 두고, 나머지는 0으로
      if (i !== index && i !== previous) page.querySelectorAll(".fig").forEach((row) => row.style.setProperty("--r", 0));
    });
    // 막대는 0에서부터 늘어나게
    requestAnimationFrame(() => requestAnimationFrame(() =>
      pages[index].querySelectorAll(".fig").forEach((row) => row.style.setProperty("--r", row.r))));
  }

  // 내용이 분석 화면보다 크면 그 방향으로 스크롤을 켬
  const sizer = board.appendChild(Object.assign(document.createElement("i"), { className: "board__sizer" }));
  function fitScroll(L, { W, H }, changed) {
    const x = (L.w || 0) > W + 1, y = (L.h || 0) > H + 1;
    board.classList.toggle("is-scroll", x || y);
    sizer.hidden = !(x || y);
    sizer.style.translate = `${Math.ceil(x ? L.w : 1) - 1}px ${Math.ceil(y ? L.h : 1) - 1}px`;
    if (changed || !(x || y)) board.scrollTo(0, y && L.fromBottom ? L.h : 0);
  }

  function apply(id, animate) {
    const m = MODES.find((x) => x.id === id) || MODES[0];
    const changed = m !== current;
    const previous = MODES.indexOf(current);
    current = m;
    animate = animate && !reduceMotion;
    timers.forEach(clearTimeout);
    timers = [];

    const view = { W: board.offsetWidth, H: board.offsetHeight };   // 스크롤 막대와 무관한 크기
    if (!animate || !faceSize) setFace(view);
    const L = m.layout(view);
    fitScroll(L, view, changed);

    // 탭
    const index = MODES.indexOf(m);
    tabs.forEach((b, i) => b.setAttribute("aria-selected", i === index));
    modesEl.style.setProperty("--i", index);
    if (changed) {
      const options = ORDER.map((c) => CATS[c].bg).filter((c) => c !== barColor);
      barColor = options[Math.floor(Math.random() * options.length)];
      track.style.backgroundColor = barColor;
    }

    // 블록: 크기 → 가로 이동 → 세로 이동 (블록이 많아 시차를 짧게)
    const stagger = Math.min(70, 700 / Math.max(1, pieces.length - 1));
    pieces.forEach((p, i) => {
      let timing = null;
      if (animate) {
        const d = i * stagger, size = `${T_SIZE}ms ${EASE} ${d}ms`;
        timing = {
          box: [
            `translate ${T_MOVE}ms ${EASE} ${d + T_SIZE}ms`,
            `transform ${T_MOVE}ms ${EASE} ${d + T_SIZE + T_MOVE}ms`,
            "opacity .25s ease",
          ].join(", "),
          face: `scale ${size}`,
        };
      }
      place(p, L.items[i], timing);
      p.el.style.zIndex = L.depth ? MAX - p.s : "";      // 겹칠 때는 작은 블록이 위로
    });

    // 기준선 · 숫자: 블록이 다 도착한 뒤에 나타남
    const total = animate ? T_SIZE + T_MOVE * 2 + stagger * (pieces.length - 1) : 0;
    if (animate && changed) {
      guides.classList.remove("is-shown");
      timers.push(setTimeout(() => { drawGuides(L.guides); guides.classList.add("is-shown"); }, total - 200));
    } else {
      drawGuides(L.guides);
      guides.classList.add("is-shown");
    }
    if (animate) timers.push(setTimeout(() => pieces.forEach((p) => place(p, p.t, null)), total));

    // 수치 · 해석
    if (changed) showReading(index, previous);
    tip.classList.remove("is-shown");
  }

  const go = (id) => {
    if (current && id === current.id) return;
    history.replaceState(null, "", `#${id}`);
    apply(id, true);
  };

  /* ---------- 키워드 탐색 · 관련 이야기 ---------- */

  let pinned = null;     // 눌러서 고른 블록
  function focus(match) {
    board.classList.toggle("has-focus", !!match);
    pieces.forEach((p) => p.el.classList.toggle("is-on", !!match && match(p)));
  }
  const rest = () => focus(pinned ? (p) => p.story === pinned.story : null);

  function showTip(p) {
    const t = p.t;
    const word = p.label.replace("\n", " ");
    tip.textContent = word === p.story.title ? word : `${word} · ${p.story.title}`;
    const below = t.y - board.scrollTop < 36;
    tip.style.translate = `${Math.round(t.x)}px ${Math.round(below ? t.y + t.s + 6 : t.y - 6)}px`;
    tip.style.transform = below ? "none" : "translateY(-100%)";
    tip.classList.add("is-shown");
  }

  function pick(p) {
    pinned = p;
    const box = $("pick");
    box.hidden = !p;
    rest();
    if (!p) return;
    $("pick-cat").textContent = `${NAMES[p.cat]} · ${p.story.when.age}살 ${p.story.when.season}`;
    $("pick-cat").style.setProperty("--c", CATS[p.cat].bg);
    $("pick-word").textContent = p.label;
    $("pick-clue").textContent = p.clue || "";
    $("pick-clue").hidden = !p.clue;
    const link = $("pick-link");
    link.href = `stories.html#${p.story.id}`;
    link.textContent = `${p.story.title} 이야기 열기 →`;
  }

  const pieceOf = (e) => {
    const el = e.target.closest(".dpiece");
    return el ? pieces[el.dataset.i] : null;
  };
  let hovered = null;
  layer.addEventListener("pointerover", (e) => {
    const p = pieceOf(e);
    if (!p || p === hovered) return;
    hovered = p;
    focus((q) => q.story === p.story);
    showTip(p);
  });
  layer.addEventListener("pointerleave", () => {
    hovered = null;
    tip.classList.remove("is-shown");
    rest();
  });
  layer.addEventListener("focusin", (e) => { const p = pieceOf(e); if (p) { focus((q) => q.story === p.story); showTip(p); } });
  layer.addEventListener("focusout", () => { tip.classList.remove("is-shown"); rest(); });
  board.addEventListener("click", (e) => {
    if (e.target.closest("a, .pick")) return;
    const p = pieceOf(e);
    pick(p && p !== pinned ? p : null);
  });
  layer.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const p = pieceOf(e);
    if (!p) return;
    e.preventDefault();
    pick(p === pinned ? null : p);
  });

  $("pick-close").addEventListener("click", () => pick(null));

  // 가로로만 넘치는 화면은 마우스 휠(세로)로도 넘김
  board.addEventListener("wheel", (e) => {
    if (!board.classList.contains("is-scroll") || board.scrollHeight > board.clientHeight + 1) return;
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    board.scrollLeft += e.deltaY;
  }, { passive: false });

  // 이야기 줄을 누르면 화면 밖에 있는 그 이야기의 블록으로 이동
  reading.addEventListener("click", (e) => {
    const row = e.target.closest(".fig[data-story]");
    if (!row || !board.classList.contains("is-scroll")) return;
    const own = pieces.filter((p) => p.story.si === +row.dataset.story).map((p) => p.t);
    const mid = (a, size) => (Math.min(...own.map((t) => t[a])) + Math.max(...own.map((t) => t[a] + t.s)) - size) / 2;
    board.scrollTo({ left: mid("x", board.clientWidth), top: mid("y", board.clientHeight), behavior: reduceMotion ? "auto" : "smooth" });
  });

  // 수치 줄에 올리면 해당 분류 · 이야기의 블록만
  reading.addEventListener("pointerover", (e) => {
    const row = e.target.closest(".fig");
    if (!row) return;
    const figs = row.parentElement;
    figs.classList.add("has-focus");
    [...figs.children].forEach((r) => r.classList.toggle("is-on", r === row));
    if (row.dataset.cat) focus((p) => p.cat === row.dataset.cat);
    else focus((p) => p.story.si === +row.dataset.story);
  });
  reading.addEventListener("pointerleave", () => {
    reading.querySelectorAll(".figs").forEach((figs) => figs.classList.remove("has-focus"));
    rest();
  });

  window.addEventListener("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea")) return;
    if (e.key === "Escape") pick(null);
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (step) {
      const i = (MODES.indexOf(current) + step + MODES.length) % MODES.length;
      go(MODES[i].id);
    }
  });

  /* ---------- 시작 ---------- */

  $("lead").textContent =
    `조립된 이야기 ${stories.length}개에서 블록 ${total.count}개를 다시 떼어 냈습니다. ` +
    "기준을 바꿔 가며 늘어놓으면, 하나씩 볼 때는 보이지 않던 경향이 드러납니다.";

  // 크기가 실제로 달라졌을 때만 다시 배치
  let size = "";
  new ResizeObserver(() => {
    const next = `${board.offsetWidth}x${board.offsetHeight}`;
    if (next === size) return;
    const first = !size;
    size = next;
    if (!first) apply(current.id, false);
  }).observe(board);

  window.addEventListener("hashchange", () => apply(location.hash.slice(1), true));
  apply(location.hash.slice(1), false);
  // 처음 위치가 잡힌 뒤부터 밀리는 움직임을 켬 (#기준 으로 바로 열 때 미끄러지지 않게)
  requestAnimationFrame(() => requestAnimationFrame(() => reading.classList.add("is-ready")));
  size = `${board.offsetWidth}x${board.offsetHeight}`;
  BlockLabel.ready.then(() => apply(current.id, false));
})();
