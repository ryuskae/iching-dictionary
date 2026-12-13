(function () {
  "use strict";

  const J = window.JakgwaeCore;
  const G = window.GanjiIChingCore;
  const app = document.getElementById("app");

  const state = {
    method: "ymdh",
    manual: false,
    manualValue: "",
    reading: null,
    data: null,
    dataError: null
  };

  const pad = (n) => String(n).padStart(2, "0");
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LINE_NAMES = ["초효", "이효", "삼효", "사효", "오효", "상효"];

  function hexInfo(tri) {
    return G.hexFromBits(tri.upper.key + tri.lower.key);
  }
  function hexEntry(info) {
    if (!state.data) return null;
    return state.data.find((h) => h.id === info.number) || null;
  }

  // ---------- 데이터 ----------
  async function loadData() {
    const sources = ["../iching.json", "https://cdn.jsdelivr.net/gh/ryuskae/iching-dictionary@main/iching.json"];
    for (const url of sources) {
      try {
        const res = await fetch(url);
        if (!res.ok) continue;
        const json = await res.json();
        state.data = json.hexagrams || json;
        state.dataError = null;
        render();
        return;
      } catch (e) { /* 다음 주소로 */ }
    }
    state.dataError = "괘사·효사 데이터를 불러오지 못했습니다. 괘 계산 결과는 그대로 볼 수 있습니다.";
    render();
  }

  // ---------- 시각 ----------
  function currentDate() {
    if (state.manual && state.manualValue) {
      const d = new Date(state.manualValue);
      if (!Number.isNaN(d.getTime())) return d;
    }
    return new Date();
  }

  function lunarOf(d) {
    if (!window.Solar) return null;
    const lunar = window.Solar.fromYmdHms(d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()).getLunar();
    const month = lunar.getMonth();
    const yearZhi = lunar.getYearZhi();
    const yearGanZhi = lunar.getYearInGanZhi();
    return {
      yearGanZhi,
      yearGanZhiKo: G.toKoreanGanji ? G.toKoreanGanji(yearGanZhi) : yearGanZhi,
      yearBranch: J.BRANCHES_HAN.indexOf(yearZhi) + 1,
      month: Math.abs(month),
      leap: month < 0,
      day: lunar.getDay()
    };
  }

  // ---------- 작괘 ----------
  function cast() {
    const d = currentDate();
    let c;
    let meta = { date: d };
    if (state.method === "ymdh") {
      const lunar = lunarOf(d);
      if (!lunar) {
        alertBox("음력 변환 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.");
        return;
      }
      const hourBranch = J.hourBranchNumber(d.getHours());
      c = J.yearMonthDayHour({ yearBranch: lunar.yearBranch, lunarMonth: lunar.month, lunarDay: lunar.day, hourBranch });
      meta.lunar = lunar;
    } else {
      c = J.clock({ hour: d.getHours(), minute: d.getMinutes(), second: d.getSeconds() });
    }
    state.reading = J.buildReading(c);
    state.reading.meta = meta;
    render();
    const res = document.getElementById("results");
    if (res && window.innerWidth < 860) res.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function alertBox(msg) {
    state.reading = null;
    state.dataError = msg;
    render();
  }

  // ---------- 그림 ----------
  function hexSvg(lines, moving, size = 64) {
    const w = size, gap = size * 0.08, h = size * 0.1;
    const total = 6 * h + 5 * gap;
    let out = `<svg width="${w}" height="${total}" viewBox="0 0 ${w} ${total}" aria-hidden="true">`;
    for (let i = 5; i >= 0; i -= 1) {
      const y = (5 - i) * (h + gap);
      const color = moving && moving.includes(i + 1) ? "var(--cinnabar)" : "var(--ink)";
      if (lines[i] === 1) {
        out += `<rect x="0" y="${y}" width="${w}" height="${h}" rx="1.5" fill="${color}"/>`;
      } else {
        const seg = w * 0.42;
        out += `<rect x="0" y="${y}" width="${seg}" height="${h}" rx="1.5" fill="${color}"/>`;
        out += `<rect x="${w - seg}" y="${y}" width="${seg}" height="${h}" rx="1.5" fill="${color}"/>`;
      }
    }
    return out + "</svg>";
  }

  function clockSvg(cast) {
    const R = 100, cx = 110, cy = 110;
    const pt = (pos, r) => {
      const a = (pos / 12) * Math.PI * 2 - Math.PI / 2;
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    };
    const segs = [
      [11, 13, "101"], [1, 2, "000"], [2, 4, "011"], [4, 5, "111"],
      [5, 7, "010"], [7, 8, "100"], [8, 10, "001"], [10, 11, "110"]
    ];
    let s = `<svg width="220" height="220" viewBox="0 0 220 220" role="img" aria-label="후천팔괘 시계 문자판">`;
    s += `<circle cx="${cx}" cy="${cy}" r="${R + 4}" fill="var(--panel)" stroke="var(--line)"/>`;
    segs.forEach(([a, b, key], i) => {
      const [x1, y1] = pt(a, R), [x2, y2] = pt(b, R);
      const large = b - a > 6 ? 1 : 0;
      const hit = key === cast.upper.key || key === cast.lower.key;
      const fill = hit ? "rgba(49,95,85,.13)" : i % 2 ? "rgba(238,231,218,.6)" : "transparent";
      s += `<path d="M${cx},${cy} L${x1},${y1} A${R},${R} 0 ${large} 1 ${x2},${y2} Z" fill="${fill}" stroke="var(--line)" stroke-width="1"/>`;
      const [tx, ty] = pt((a + b) / 2, R * 0.62);
      const t = J.TRIGRAMS[key];
      s += `<text x="${tx}" y="${ty + 5}" text-anchor="middle" font-size="15" font-family="var(--serif)" fill="${hit ? "var(--jade)" : "var(--muted)"}" font-weight="${hit ? 700 : 400}">${t.ko}</text>`;
    });
    for (let n = 1; n <= 12; n += 1) {
      const [x, y] = pt(n, R - 9);
      s += `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10" fill="var(--muted)">${n}</text>`;
    }
    const hand = (pos, len, width, color) => {
      const [x, y] = pt(pos, len);
      return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
    };
    s += hand(cast.hourPos, 52, 5, "var(--ink)");
    s += hand(cast.minutePos, 78, 3, "var(--ink)");
    s += hand(cast.secondPos, 88, 1.4, "var(--cinnabar)");
    s += `<circle cx="${cx}" cy="${cy}" r="4" fill="var(--ink)"/>`;
    return s + "</svg>";
  }

  // ---------- 화면 ----------
  function renderControls() {
    const d = currentDate();
    const lunar = lunarOf(d);
    const branch = J.BRANCHES_KO[J.hourBranchNumber(d.getHours()) - 1];
    const lunarText = lunar
      ? `음력 ${lunar.leap ? "윤" : ""}${lunar.month}월 ${lunar.day}일 · ${esc(lunar.yearGanZhiKo)}년 · ${branch}시`
      : "음력 변환 준비 중";
    const ymdhHelp = "음력 연·월·일과 시의 지지 순서를 더해 선천팔괘 수로 상괘·하괘를 짓고, 6으로 나눈 나머지로 동효를 정합니다.";
    const clockHelp = "시계 문자판에 후천팔괘를 배치하고 짧은 침으로 상괘, 긴 침으로 하괘, 초침으로 동효를 정합니다.";
    return `
      <section class="panel">
        <div class="eyebrow">作卦法</div>
        <h2>작괘 방법</h2>
        <div class="segmented" role="group" aria-label="작괘 방법">
          <button type="button" data-method="ymdh" aria-pressed="${state.method === "ymdh"}">연월일시 작괘</button>
          <button type="button" data-method="clock" aria-pressed="${state.method === "clock"}">시계 작괘</button>
        </div>
        <p class="helper" style="margin-top:10px">${state.method === "ymdh" ? ymdhHelp : clockHelp}</p>
      </section>
      <section class="panel">
        <div class="eyebrow">時刻</div>
        <h2>${state.manual ? "지정한 시각" : "지금 시각"}</h2>
        <div class="now">
          <div class="time" id="live-time">${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}</div>
          <div class="date" id="live-date">${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 · ${lunarText}</div>
        </div>
        <label style="display:flex;gap:8px;align-items:center;margin:12px 0 8px;font-size:13.5px">
          <input type="checkbox" id="manual-toggle" ${state.manual ? "checked" : ""}> 시각 직접 입력
        </label>
        ${state.manual ? `<div class="fields"><label style="grid-column:1/-1">양력 날짜와 시각<input type="datetime-local" step="1" id="manual-input" value="${esc(state.manualValue)}"></label></div>` : ""}
      </section>
      <button type="button" class="cast-btn" id="cast-btn">괘 짓기</button>
    `;
  }

  function stepsYmdh(r) {
    const c = r.cast, l = r.meta.lunar;
    const yb = J.BRANCHES_KO[c.inputs.yearBranch - 1];
    const hb = J.BRANCHES_KO[c.inputs.hourBranch - 1];
    const show = (sum, div, rem) => `${sum} ÷ ${div} → 나머지 ${sum % div}${sum % div === 0 ? ` (0은 ${div}로 봄)` : ""}`;
    return `
      <table class="steps">
        <tr><th>연</th><td>${esc(l.yearGanZhiKo)}년 → ${yb}(${c.inputs.yearBranch})</td></tr>
        <tr><th>월·일</th><td>음력 ${l.leap ? "윤" : ""}${c.inputs.lunarMonth}월 ${c.inputs.lunarDay}일</td></tr>
        <tr><th>시</th><td>${hb}시(${c.inputs.hourBranch})</td></tr>
        <tr><th>상괘</th><td class="calc">${c.inputs.yearBranch} + ${c.inputs.lunarMonth} + ${c.inputs.lunarDay} = ${c.ymd} · ${show(c.ymd, 8)} → <b>${c.upper.ko}${c.upper.nature}</b> ${c.upper.sym}</td></tr>
        <tr><th>하괘</th><td class="calc">${c.ymd} + ${c.inputs.hourBranch} = ${c.total} · ${show(c.total, 8)} → <b>${c.lower.ko}${c.lower.nature}</b> ${c.lower.sym}</td></tr>
        <tr><th>동효</th><td class="calc">${c.total} · ${show(c.total, 6)} → <b>${LINE_NAMES[c.moving[0] - 1]}</b></td></tr>
      </table>
      <p class="note">선천팔괘 수: 건1 태2 리3 진4 손5 감6 간7 곤8 · 시지: 자시(23~1시)=1 … 해시(21~23시)=12</p>`;
  }

  function stepsClock(r) {
    const c = r.cast;
    const t = `${c.inputs.hour}시 ${c.inputs.minute}분 ${c.inputs.second}초`;
    const mv = c.moving.map((n) => LINE_NAMES[n - 1]).join("과 ");
    const onNumber = c.moving.length === 2;
    const secDial = c.inputs.second / 5;
    return `
      <div class="clockwrap">
        ${clockSvg(c)}
        <div>
          <table class="steps">
            <tr><th>시각</th><td>${t}</td></tr>
            <tr><th>짧은 침</th><td>문자판 ${(c.hourPos === 0 ? 12 : c.hourPos).toFixed(2)} 자리 → 상괘 <b>${c.upper.ko}${c.upper.nature}</b> ${c.upper.sym}</td></tr>
            <tr><th>긴 침</th><td>문자판 ${(c.minutePos === 0 ? 12 : c.minutePos).toFixed(2)} 자리 → 하괘 <b>${c.lower.ko}${c.lower.nature}</b> ${c.lower.sym}</td></tr>
            <tr><th>초침</th><td>문자판 ${secDial === 0 ? 12 : secDial} 자리${onNumber ? "(숫자 위)" : ""} → <b>${mv}</b>${onNumber ? " 함께 동" : ""}</td></tr>
          </table>
          <p class="note">리 11~1 · 곤 1~2 · 태 2~4 · 건 4~5 · 감 5~7 · 간 7~8 · 진 8~10 · 손 10~11. 침이 경계 숫자 위에 있으면 시계 방향으로 다음 괘로 봅니다.</p>
        </div>
      </div>`;
  }

  function hexCard(label, tri, lines, moving) {
    const info = hexInfo(tri);
    return `
      <div class="hexcard">
        <div class="label">${label}</div>
        ${hexSvg(lines, moving)}
        <div class="name">${esc(info.name)} <span style="color:var(--muted);font-size:17px">${esc(info.han)}</span></div>
        <div class="sub">제${info.number}괘 · ${tri.upper.ko}(${tri.upper.nature}) 위 ${tri.lower.ko}(${tri.lower.nature})</div>
      </div>`;
  }

  function textBlock(pos, han, ko, moving) {
    return `<div class="text-block${moving ? " moving" : ""}"><div class="pos">${esc(pos)}</div><div class="han">${esc(han)}</div><div class="ko">${esc(ko)}</div></div>`;
  }

  function renderTexts(r) {
    if (state.dataError && !state.data) return `<p class="error">${esc(state.dataError)}</p>`;
    const orig = hexEntry(hexInfo(r.original));
    const chg = hexEntry(hexInfo(r.changed));
    if (!orig) return `<p class="helper">괘사·효사를 불러오는 중입니다…</p>`;
    const moving = r.cast.moving;
    let html = textBlock("괘사 · " + hexInfo(r.original).name, orig.judgment.original, orig.judgment.korean, false);
    moving.forEach((n) => {
      const ln = orig.lines.find((x) => x.line === n);
      if (ln) html += textBlock(`동효 · ${ln.position}`, ln.original, ln.korean, true);
    });
    html += `<details><summary>대상전과 나머지 효사 보기</summary>`;
    html += textBlock("대상전", orig.image.original, orig.image.korean, false);
    orig.lines.filter((x) => !moving.includes(x.line)).forEach((ln) => {
      html += textBlock(ln.position, ln.original, ln.korean, false);
    });
    html += `</details>`;
    if (chg) {
      html += `<details><summary>지괘 ${esc(hexInfo(r.changed).name)}의 괘사 보기</summary>`;
      html += textBlock("괘사 · " + hexInfo(r.changed).name, chg.judgment.original, chg.judgment.korean, false);
      html += textBlock("대상전", chg.image.original, chg.image.korean, false);
      html += `</details>`;
    }
    return html;
  }

  function renderResults() {
    const r = state.reading;
    if (!r) {
      return `<section class="panel empty"><div class="big">卦</div><div>작괘 방법을 고르고 <b>괘 짓기</b>를 누르면<br>그 순간의 시각으로 괘를 짓습니다.</div>${state.dataError ? `<p class="error">${esc(state.dataError)}</p>` : ""}</section>`;
    }
    const d = r.meta.date;
    const when = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const o = hexInfo(r.original), c = hexInfo(r.changed);
    const mo = hexInfo(r.mutualOriginal), mc = hexInfo(r.mutualChanged);
    const moveLabel = r.cast.moving.map((n) => LINE_NAMES[n - 1]).join("·");
    return `
      <section class="panel">
        <div class="eyebrow">${r.cast.method === "ymdh" ? "年月日時 作卦" : "時計 作卦"} · ${when}</div>
        <h2>${esc(o.name)} ${esc(moveLabel)} 동 → ${esc(c.name)}</h2>
        <div class="hexrow">
          ${hexCard("本卦 본괘", r.original, r.original.lines, r.cast.moving)}
          <div class="arrow"><span class="ar-h">→</span><span class="ar-v">↓</span><small>${esc(moveLabel)}</small></div>
          ${hexCard("之卦 지괘", r.changed, r.changed.lines, r.cast.moving)}
        </div>
        <div class="mutual">
          <div>본괘의 호괘 · <b>${esc(mo.name)}</b> (${r.mutualOriginal.upper.ko}·${r.mutualOriginal.lower.ko})</div>
          <div>지괘의 호괘 · <b>${esc(mc.name)}</b> (${r.mutualChanged.upper.ko}·${r.mutualChanged.lower.ko})</div>
        </div>
      </section>
      <section class="panel">
        <div class="eyebrow">計算</div>
        <h3>괘를 지은 과정</h3>
        ${r.cast.method === "ymdh" ? stepsYmdh(r) : stepsClock(r)}
      </section>
      <section class="panel">
        <div class="eyebrow">卦辭 · 爻辭</div>
        <h3>괘사와 동효의 효사</h3>
        ${renderTexts(r)}
      </section>`;
  }

  function render() {
    app.innerHTML = `
      <header class="topbar">
        <div class="brand">
          <div class="brand-mark">時</div>
          <div>
            <h1>시간작괘</h1>
            <p>『대산주역점해』의 연월일시 작괘법 · 시계 작괘법</p>
          </div>
        </div>
        <nav class="toplinks">
          <a href="../">주역 사전</a>
          <a href="../fortune/">간지괘운</a>
        </nav>
      </header>
      <div class="layout">
        <aside class="controls">${renderControls()}</aside>
        <main class="results" id="results">${renderResults()}</main>
      </div>`;
    bind();
  }

  function bind() {
    app.querySelectorAll("[data-method]").forEach((b) => b.addEventListener("click", () => {
      state.method = b.dataset.method;
      state.reading = null;
      render();
    }));
    const toggle = document.getElementById("manual-toggle");
    toggle.addEventListener("change", () => {
      state.manual = toggle.checked;
      if (state.manual && !state.manualValue) {
        const d = new Date();
        state.manualValue = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
      }
      render();
    });
    const input = document.getElementById("manual-input");
    if (input) input.addEventListener("change", () => { state.manualValue = input.value; render(); });
    document.getElementById("cast-btn").addEventListener("click", cast);
  }

  // 지금 시각 표시만 1초마다 갱신합니다.
  setInterval(() => {
    if (state.manual) return;
    const el = document.getElementById("live-time");
    if (!el) return;
    const d = new Date();
    el.textContent = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    if (d.getSeconds() === 0) {
      const lunar = lunarOf(d);
      const dateEl = document.getElementById("live-date");
      if (dateEl && lunar) {
        const branch = J.BRANCHES_KO[J.hourBranchNumber(d.getHours()) - 1];
        dateEl.textContent = `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 · 음력 ${lunar.leap ? "윤" : ""}${lunar.month}월 ${lunar.day}일 · ${lunar.yearGanZhiKo}년 · ${branch}시`;
      }
    }
  }, 1000);

  render();
  loadData();
})();
