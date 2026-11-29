/* =========================================================
   모든 페이지가 함께 쓰는 값: 분류색, 움직임의 가속 곡선
   - 다른 스크립트보다 먼저 불러올 것
   ========================================================= */

const Common = (() => {
  "use strict";

  return {
    CATS: {
      context:  { bg: "#181818", fg: "#F9FAFB" },   // 상황·맥락
      action:   { bg: "#00A3EE", fg: "#F9FAFB" },   // 행동·대응
      reaction: { bg: "#FFEF00", fg: "#181818" },   // 타인의 반응
      result:   { bg: "#009D54", fg: "#F9FAFB" },   // 결과·영향
      emotion:  { bg: "#F90081", fg: "#F9FAFB" },   // 감정
    },
    EASE: "cubic-bezier(.65, 0, .35, 1)",           // CSS transition 용
    // 같은 가속 곡선을 JS에서 계산할 때 (t: 0~1)
    ease(t) {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      if (t < 0.5) return 4 * t * t * t;
      const u = -2 * t + 2;
      return 1 - (u * u * u) / 2;
    },
  };
})();
