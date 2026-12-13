(function (root, factory) {
  const core = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = core;
  root.JakgwaeCore = core;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  // 팔괘는 위 효부터 아래 효 순서의 비트로 적습니다(1 = 양효). 운세 앱(core.js)의 표기와 같습니다.
  const TRIGRAMS = {
    "111": { key: "111", ko: "건", han: "乾", nature: "천", sym: "☰" },
    "011": { key: "011", ko: "태", han: "兌", nature: "택", sym: "☱" },
    "101": { key: "101", ko: "리", han: "離", nature: "화", sym: "☲" },
    "001": { key: "001", ko: "진", han: "震", nature: "뢰", sym: "☳" },
    "110": { key: "110", ko: "손", han: "巽", nature: "풍", sym: "☴" },
    "010": { key: "010", ko: "감", han: "坎", nature: "수", sym: "☵" },
    "100": { key: "100", ko: "간", han: "艮", nature: "산", sym: "☶" },
    "000": { key: "000", ko: "곤", han: "坤", nature: "지", sym: "☷" }
  };

  // 선천팔괘 수: 일건천, 이태택, 삼리화, 사진뢰, 오손풍, 육감수, 칠간산, 팔곤지
  const SEONCHEON = { 1: "111", 2: "011", 3: "101", 4: "001", 5: "110", 6: "010", 7: "100", 8: "000" };

  const BRANCHES_KO = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
  const BRANCHES_HAN = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

  // 나머지가 0이면 마지막 수로 봅니다(8로 나누면 8 = 곤, 6으로 나누면 6 = 상효).
  function remainder(total, divisor) {
    const r = total % divisor;
    return r === 0 ? divisor : r;
  }

  // 시간 지지 숫자 환산표: 자시(23~1시) = 1, 축시(1~3시) = 2 … 해시(21~23시) = 12
  function hourBranchNumber(hour) {
    return (Math.floor((Number(hour) + 1) / 2) % 12) + 1;
  }

  // 연월일시 작괘법(『대산주역점해』 69~70쪽)
  //  ① 연지 순서 + 음력 월 + 음력 일 → 8로 나눈 나머지 = 상괘
  //  ② ①의 합 + 시지 순서 → 8로 나눈 나머지 = 하괘
  //  ③ ②의 합 → 6으로 나눈 나머지 = 동효
  function yearMonthDayHour({ yearBranch, lunarMonth, lunarDay, hourBranch }) {
    const ymd = yearBranch + lunarMonth + lunarDay;
    const total = ymd + hourBranch;
    const upperNum = remainder(ymd, 8);
    const lowerNum = remainder(total, 8);
    const moving = remainder(total, 6);
    return {
      method: "ymdh",
      inputs: { yearBranch, lunarMonth, lunarDay, hourBranch },
      ymd,
      total,
      upperNum,
      lowerNum,
      upper: TRIGRAMS[SEONCHEON[upperNum]],
      lower: TRIGRAMS[SEONCHEON[lowerNum]],
      moving: [moving]
    };
  }

  // 시계 문자판의 후천팔괘 배치(『대산주역점해』 67쪽).
  // 사정괘는 두 칸, 사우괘는 한 칸을 차지합니다. 경계 숫자는 시계 방향으로 다음 괘에 넣습니다.
  const DIAL = [
    { from: 11, to: 13, key: "101" }, // 리: 11~1
    { from: 1, to: 2, key: "000" },   // 곤: 1~2
    { from: 2, to: 4, key: "011" },   // 태: 2~4
    { from: 4, to: 5, key: "111" },   // 건: 4~5
    { from: 5, to: 7, key: "010" },   // 감: 5~7
    { from: 7, to: 8, key: "100" },   // 간: 7~8
    { from: 8, to: 10, key: "001" },  // 진: 8~10
    { from: 10, to: 11, key: "110" }  // 손: 10~11
  ];

  function trigramAtDial(position) {
    let p = ((position % 12) + 12) % 12;
    if (p < 1) p += 12;
    const slot = DIAL.find((d) => p >= d.from && p < d.to);
    return TRIGRAMS[slot.key];
  }

  // 시계 작괘법: 시침 = 상괘, 분침 = 하괘, 초침 = 동효.
  // 초침이 10초 단위 숫자 위에 정확히 있으면 양쪽 두 효가 함께 동합니다(12에 있으면 초효와 상효).
  function clock({ hour, minute, second }) {
    const h = Number(hour), m = Number(minute), s = Number(second);
    const hourPos = (h % 12) + m / 60 + s / 3600;
    const minutePos = (m + s / 60) / 5;
    const secondPos = s / 5;
    let moving;
    if (s % 10 === 0) {
      const k = s / 10;
      moving = k === 0 ? [1, 6] : [k, k + 1];
    } else {
      moving = [Math.floor(s / 10) + 1];
    }
    return {
      method: "clock",
      inputs: { hour: h, minute: m, second: s },
      hourPos,
      minutePos,
      secondPos,
      upper: trigramAtDial(hourPos),
      lower: trigramAtDial(minutePos),
      moving
    };
  }

  // 아래에서 위로 1~6효. bits는 상괘(위→아래) + 하괘(위→아래) 순서입니다.
  function bitsFromLines(lines) {
    // lines[0] = 초효
    return [5, 4, 3, 2, 1, 0].map((i) => String(lines[i])).join("");
  }
  function linesOf(upperKey, lowerKey) {
    const bits = upperKey + lowerKey;
    const lines = [];
    for (let i = 1; i <= 6; i += 1) lines.push(Number(bits[6 - i]));
    return lines;
  }

  function hexKeysFromLines(lines) {
    const bits = bitsFromLines(lines);
    return { upper: bits.slice(0, 3), lower: bits.slice(3) };
  }

  // 본괘·지괘·호괘를 계산합니다.
  function buildReading(cast) {
    const lines = linesOf(cast.upper.key, cast.lower.key);
    const changed = lines.slice();
    cast.moving.forEach((n) => { changed[n - 1] = 1 - changed[n - 1]; });
    const mutual = (ls) => {
      const lowerKey = [4, 3, 2].map((n) => ls[n - 1]).join("");
      const upperKey = [5, 4, 3].map((n) => ls[n - 1]).join("");
      return { upper: TRIGRAMS[upperKey], lower: TRIGRAMS[lowerKey] };
    };
    const changedKeys = hexKeysFromLines(changed);
    return {
      cast,
      original: { upper: cast.upper, lower: cast.lower, lines },
      changed: { upper: TRIGRAMS[changedKeys.upper], lower: TRIGRAMS[changedKeys.lower], lines: changed },
      mutualOriginal: mutual(lines),
      mutualChanged: mutual(changed)
    };
  }

  return {
    TRIGRAMS,
    SEONCHEON,
    BRANCHES_KO,
    BRANCHES_HAN,
    remainder,
    hourBranchNumber,
    yearMonthDayHour,
    clock,
    trigramAtDial,
    buildReading,
    linesOf
  };
});
