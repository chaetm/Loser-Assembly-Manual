/* =========================================================
   조형물 글씨 규칙 (모든 페이지 공통)
   ---------------------------------------------------------
   "4글자 한 줄 = 블록 한 변의 92.5%"
   글자 수나 블록 크기와 상관없이 이 비율 하나를 사용함.
   - HTML 블록: 블록에 container-type: size, 글씨에 class="block-label"
   - SVG  블록: BlockLabel.ratio / LEFT / BASELINE / LINE 사용
   ========================================================= */

const BlockLabel = (() => {
  "use strict";

  const REF = "프로젝트";    // 기준이 되는 4글자
  const FILL = 0.925;        // 4글자가 블록 폭에서 차지하는 비율

  const api = {
    ratio: 0.265,            // 글씨 크기 ÷ 블록 한 변 (폰트 로드 후 실측값으로 갱신)
    LEFT: 0.034,             // 왼쪽 여백 ÷ 블록 한 변
    BASELINE: 0.92,          // 첫 줄 기준선 (글씨 크기의 배수)
    LINE: 1.13,              // 줄 간격 (글씨 크기의 배수)
    ready: null,             // 웹폰트까지 반영되면 완료
  };

  function measure() {
    const probe = document.createElement("span");
    probe.className = "block-label";
    probe.textContent = REF;
    probe.style.cssText = "visibility:hidden;font-size:100px";
    document.body.appendChild(probe);
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    if (!width) return;
    api.ratio = (FILL * 100) / width;
    document.documentElement.style.setProperty("--label-ratio", api.ratio);
  }

  measure();
  api.ready = Promise.allSettled([
    document.fonts.load("700 100px Pretendard", REF),
    document.fonts.ready,
  ]).then(measure);

  return api;
})();
