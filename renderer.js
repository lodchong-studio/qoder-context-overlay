"use strict";
const api = window.overlay;
const root = document.getElementById("root");
const card = document.getElementById("card");
const badge = document.getElementById("badge");
const usedEl = document.getElementById("used");
const limitEl = document.getElementById("limit");
const pctEl = document.getElementById("pct");
const subEl = document.getElementById("sub");
const col1 = document.getElementById("col1");
const col2 = document.getElementById("col2");
const barEl = document.getElementById("bar");
const footLeft = document.getElementById("footLeft");
const footRight = document.getElementById("footRight");
const uChat = document.getElementById("uChat");
const u5h = document.getElementById("u5h");
const u7d = document.getElementById("u7d");
const updatedEl = document.getElementById("updated");
const badgePct = document.getElementById("badgePct");
const badgeFill = document.getElementById("badgeFill");
const refreshBtn = document.getElementById("refreshBtn");

const TONE = { normal: "#4d8df6", warn: "#eab308", danger: "#ef4444" };
let collapseTimer = null;
let dragging = false;
let dragSafety = null;

function fmtTokens(n) {
  const value = Number(n) || 0;
  if (value >= 1000000) return (value / 1000000).toFixed(1) + "M";
  if (value >= 1000) return (value / 1000).toFixed(1) + "k";
  return String(Math.round(value));
}

function fmtPct(n) {
  return (Number(n) || 0).toFixed(1) + "%";
}

function fmtCredits(n) {
  return (Number(n) || 0).toFixed(2);
}

function fmtInt(n) {
  return (Number(n) || 0).toLocaleString("en-US");
}

function requestExpand() {
  if (dragging) return;
  clearTimeout(collapseTimer);
  if (api) api.expand();
}

function scheduleCollapse() {
  if (dragging) return;
  clearTimeout(collapseTimer);
  collapseTimer = setTimeout(() => {
    if (api) api.collapse();
  }, 320);
}

function makeRow(category) {
  const row = document.createElement("div");
  row.className = "row";
  const dot = document.createElement("span");
  dot.className = "dot";
  dot.style.background = category.color;
  const label = document.createElement("span");
  label.className = "label";
  label.textContent = category.label;
  const value = document.createElement("span");
  value.className = "val";
  const prefix = category.estimated && category.tokens > 0 ? "≈" : "";
  value.textContent = prefix + fmtTokens(category.tokens);
  value.title = category.label + ": " + (category.estimated ? "≈" : "") + fmtTokens(category.tokens);
  row.append(dot, label, value);
  return row;
}

function clearView(message) {
  usedEl.textContent = "—";
  limitEl.textContent = "—";
  pctEl.textContent = " (—)";
  subEl.textContent = message || "รอข้อมูล Qoder...";
  col1.replaceChildren();
  col2.replaceChildren();
  barEl.replaceChildren();
  footLeft.textContent = "—";
  footRight.textContent = "token ≈ ประมาณ";
  uChat.textContent = "—";
  u5h.textContent = "—";
  u7d.textContent = "—";
  updatedEl.textContent = "—";
  badgePct.textContent = "—";
  badgeFill.style.width = "0%";
  badgeFill.style.background = TONE.normal;
}

function render(data) {
  if (!data || !data.ok) {
    clearView(
      data && data.error === "ACTIVE_SESSION_NOT_FOUND"
        ? "ไม่พบไฟล์ของแชทที่เปิดอยู่ — กด ↻ หรือคลิกขวา > รีเฟรช"
        : data && data.error === "NO_SESSION"
          ? "ยังไม่พบแชท Qoder — เปิดแชทแล้วส่งข้อความ 1 ครั้ง"
          : "ยังอ่านข้อมูล Qoder ไม่ได้ — คลิกขวา > รีเฟรช"
    );
    return;
  }

  const pct = Number(data.ratioPct) || 0;
  usedEl.textContent = fmtTokens(data.usedTokens);
  limitEl.textContent = fmtTokens(data.limitTokens);
  pctEl.textContent = " (" + fmtPct(pct) + ")";
  badgePct.textContent = fmtPct(pct);
  badgeFill.style.width = Math.min(100, Math.max(0, pct)) + "%";
  badgeFill.style.background = pct >= 85 ? TONE.danger : pct >= 60 ? TONE.warn : TONE.normal;

  const parts = [];
  if (data.workspace && data.workspace === data.sessionShort) parts.push("แชท " + data.sessionShort);
  else {
    if (data.workspace) parts.push(data.workspace);
    if (data.sessionShort) parts.push(data.sessionShort);
  }
  if (data.account) parts.push(data.account);
  subEl.textContent = parts.join(" · ");
  subEl.title = data.sessionPath || "";

  const categories = Array.isArray(data.categories) ? data.categories : [];
  col1.replaceChildren(...categories.slice(0, 5).map(makeRow));
  col2.replaceChildren(...categories.slice(5, 10).map(makeRow));

  const denominator = Math.max(Number(data.usedTokens) || 0, (Number(data.measuredTokens) || 0) + (Number(data.residualTokens) || 0), 1);
  const segments = document.createDocumentFragment();
  for (const category of categories) {
    if (!category.tokens) continue;
    const segment = document.createElement("span");
    segment.className = "seg";
    segment.style.width = (category.tokens / denominator) * 100 + "%";
    segment.style.background = category.color;
    segment.title = category.label + " ≈" + fmtTokens(category.tokens);
    segments.appendChild(segment);
  }
  if ((Number(data.residualTokens) || 0) > 0) {
    const segment = document.createElement("span");
    segment.className = "seg rest";
    segment.style.width = (data.residualTokens / denominator) * 100 + "%";
    segment.title = "ระบบภายในที่มองไม่เห็น ≈" + fmtTokens(data.residualTokens);
    segments.appendChild(segment);
  }
  barEl.replaceChildren(segments);

  footLeft.textContent = "วัดได้ ≈" + fmtTokens(data.measuredTokens) + " · ระบบภายใน ≈" + fmtTokens(data.residualTokens);
  footRight.textContent = data.normalized ? "ปรับสัดส่วนให้พอดี context จริง" : "token ≈ ประมาณ";

  uChat.textContent = fmtCredits(data.sessionCredits) + " · " + fmtInt(data.sessionRequests) + " คำขอ";
  u5h.textContent = fmtCredits(data.credits5h) + " · " + fmtInt(data.requests5h) + " คำขอ";
  u7d.textContent = fmtCredits(data.credits7d) + " · " + fmtInt(data.requests7d) + " คำขอ";
  updatedEl.textContent = "อัปเดต " + (data.updatedLabel || "—") + " · live 2s";
}

if (!api) {
  clearView("preload ไม่ทำงาน");
} else {
  api.onData(render);
  api.onState((state) => {
    root.classList.toggle("expanded", Boolean(state && state.expanded));
  });
  api.ready();

  badge.addEventListener("mouseenter", requestExpand);
  card.addEventListener("mouseenter", requestExpand);
  root.addEventListener("mouseleave", scheduleCollapse);

  function onPointerDown(event) {
    if (event.button !== 0 || !api) return;
    if (event.target && event.target.closest && event.target.closest("button")) return;
    dragging = true;
    clearTimeout(collapseTimer);
    clearTimeout(dragSafety);
    root.classList.add("dragging");
    api.dragStart(event.screenX, event.screenY);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
    dragSafety = setTimeout(() => {
      if (!dragging) return;
      dragging = false;
      root.classList.remove("dragging");
      api.dragEnd();
    }, 15000);
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (dragging && api) api.dragMove(event.screenX, event.screenY);
  }

  function onPointerUp() {
    if (!dragging) return;
    dragging = false;
    clearTimeout(dragSafety);
    root.classList.remove("dragging");
    if (api) api.dragEnd();
  }

  badge.addEventListener("pointerdown", onPointerDown);
  card.addEventListener("pointerdown", onPointerDown);
  document.addEventListener("pointermove", onPointerMove);
  document.addEventListener("pointerup", onPointerUp);
  document.addEventListener("pointercancel", onPointerUp);

  refreshBtn.addEventListener("click", () => {
    api.refresh();
    refreshBtn.classList.add("spin");
    setTimeout(() => refreshBtn.classList.remove("spin"), 900);
  });

  document.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    api.menu();
  });
}
