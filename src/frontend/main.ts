import { createOffice, updateResearchScreens, blinkServers } from "./office/scene";
import {
  createBots,
  applyBotStatus,
  onBotStatus,
  updateBotMotion,
  updateIdleLeisure,
  setLeisureSpots,
  headWorldPosition,
  type VisualState,
  type BotRuntime,
} from "./office/bots";
import { DAYLIGHT_STORAGE_KEY, resolveDaylight, toggleDaylight, type DaylightMode } from "./office/daylight";
import { createDemoOverrides } from "./office/demoControls";
import { initDemoPanel, type DemoPanelApi } from "./office/demoPanel";
import { bubbleFallback, formatTooltip, pickBubbleIds as pickBubbleIdsFrom } from "./office/bubble";
import { getLocale, initLang, onLangChange, setLang, t, toggleLang, getLang } from "./i18n";
import { createActivityFeed } from "./office/activityFeed";
import { parseUrlState, syncUrl } from "./urlState";
import { createSimulator } from "./office/simulate";
import { TEAM, AGENT_ALIASES, type BotId } from "./team";
import * as THREE from "three";

const DEMO = import.meta.env.MODE === "demo";
if (DEMO) document.body.classList.add("demo");

const canvas = document.querySelector("#office") as HTMLCanvasElement;
const overlaysRoot = document.querySelector("#overlays") as HTMLElement;
const livePill = document.querySelector("#live-pill") as HTMLElement;
const feedWarn = document.querySelector("#feed-warn") as HTMLElement;
const usageMain = document.querySelector("#usage-main") as HTMLElement;
const usageMeta = document.querySelector("#usage-meta") as HTMLElement;
const form = document.querySelector("#login-form") as HTMLFormElement;
const loginError = document.querySelector("#login-error") as HTMLElement;

let office: ReturnType<typeof createOffice> | null = null;
let bots: Map<BotId, BotRuntime> | null = null;
let daylight: DaylightMode = "day";
let sim: ReturnType<typeof createSimulator> | null = null;
let demoOverrides: ReturnType<typeof createDemoOverrides> | null = null;
let demoPanel: DemoPanelApi | null = null;

const overlayEls = new Map<BotId, HTMLDivElement>();
const tmp = new THREE.Vector3();

function safeStorage(op: "get" | "set", value?: string): string | null {
  try {
    if (op === "get") return localStorage.getItem(DAYLIGHT_STORAGE_KEY);
    if (value) localStorage.setItem(DAYLIGHT_STORAGE_KEY, value);
  } catch {}
  return null;
}

function icoClass(state: VisualState) {
  if (state === "working") return "ok";
  if (state === "waiting") return "wait";
  if (state === "error") return "err";
  if (state === "pause") return "pause";
  return "idle";
}

function icoSvg(state: VisualState) {
  if (state === "working") return '<svg viewBox="0 0 16 16"><path d="M6.5 11.5 3 8l1.2-1.2 2.3 2.3 5.3-5.3L13 5z"/></svg>';
  if (state === "waiting") return '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  if (state === "error") return '<svg viewBox="0 0 16 16"><path d="M8 2 14 13H2z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 6v3.5M8 11.5v.5" stroke="currentColor" stroke-width="1.4"/></svg>';
  return '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3"/></svg>';
}

function ensureOverlays() {
  if (!bots) return;
  for (const bot of bots.values()) {
    let el = overlayEls.get(bot.id);
    if (!el) {
      el = document.createElement("div");
      el.className = "bot-overlay";
      el.innerHTML = `
        <div class="bot-bubble hidden"></div>
        <div class="bot-pill"><span class="ico ok" aria-hidden="true"></span><span class="name"></span></div>
        <div class="bot-stem"></div>`;
      overlaysRoot.appendChild(el);
      overlayEls.set(bot.id, el);
    }
    (el.querySelector(".name") as HTMLElement).textContent = bot.member.label;
  }
}

function pickBubbleIds(): Set<string> {
  return bots ? pickBubbleIdsFrom([...bots.values()]) : new Set();
}

function syncOverlayContent(bot: BotRuntime, bubbleIds: Set<string>) {
  const el = overlayEls.get(bot.id);
  if (!el) return;
  const ico = el.querySelector(".ico") as HTMLElement;
  ico.className = "ico " + icoClass(bot.state);
  const svg = icoSvg(bot.state);
  if (ico.dataset.svg !== svg) {
    ico.innerHTML = svg;
    ico.dataset.svg = svg;
  }
  const bubble = el.querySelector(".bot-bubble") as HTMLElement;
  const show =
    bubbleIds.has(bot.id) &&
    (bot.state === "working" || bot.state === "waiting" || bot.state === "error" || bot.state === "pause");
  if (show) {
    bubble.textContent = bot.text || bubbleFallback(bot.state);
    bubble.classList.remove("hidden");
  } else {
    bubble.classList.add("hidden");
    bubble.textContent = "";
  }
}

function projectOverlays() {
  if (!office || !bots) return;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width;
  const h = rect.height;
  const bubbleIds = pickBubbleIds();

  type Pt = { id: string; el: HTMLDivElement; ax: number; ay: number; x: number; y: number; pw: number; ph: number; hide: boolean };
  const pts: Pt[] = [];

  for (const bot of bots.values()) {
    const el = overlayEls.get(bot.id);
    if (!el) continue;
    syncOverlayContent(bot, bubbleIds);
    const stem0 = el.querySelector(".bot-stem") as HTMLElement | null;
    if (stem0) {
      stem0.classList.remove("leader");
      stem0.style.height = "0px";
      stem0.style.opacity = "0";
      stem0.style.transform = "translateX(-50%)";
    }
    headWorldPosition(bot, tmp);
    tmp.project(office.camera);
    const ax = (tmp.x * 0.5 + 0.5) * w;
    const ay = (-tmp.y * 0.5 + 0.5) * h;
    const hide = tmp.z > 1 || ax < -50 || ay < -50 || ax > w + 50 || ay > h + 50;

    el.style.opacity = hide ? "0" : "1";
    el.style.transform = `translate(${ax}px, ${ay}px) translate(-50%, -100%)`;
    const bw = Math.max(el.offsetWidth, 56);
    const bh = Math.max(el.offsetHeight, 22);
    pts.push({ id: bot.id, el, ax, ay, x: ax, y: ay, pw: bw, ph: bh, hide });
  }

  // Simple collision avoidance for labels
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const a = pts[i], b = pts[j];
      if (a.hide || b.hide) continue;
      const overlapX = Math.min(a.x + a.pw / 2, b.x + b.pw / 2) - Math.max(a.x - a.pw / 2, b.x - b.pw / 2);
      const overlapY = Math.min(a.y, b.y) - Math.max(a.y - a.ph, b.y - b.ph);
      if (overlapX > 0 && overlapY > 0) {
        if (a.y < b.y) a.y -= overlapY + 4;
        else b.y -= overlapY + 4;
      }
    }
  }

  for (const p of pts) {
    if (p.hide) continue;
    p.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
  }
}

let lastSnapshot: any = null;

function applySnapshot(data: any) {
  if (!bots || !office) return;
  lastSnapshot = data;

  if (!sim?.active) {
    let working = 0, waiting = 0, idle = 0;
    for (const member of TEAM) {
      const bot = bots.get(member.id)!;
      const aliasKeys = Object.entries(AGENT_ALIASES).filter(([, id]) => id === member.id).map(([k]) => k);
      const remote = data.agents[member.id] || data.agents[Object.keys(data.agents).find((k) => {
        const lk = k.toLowerCase();
        return lk === member.id.toLowerCase() || lk === member.label.toLowerCase() || aliasKeys.includes(lk);
      }) || ""];
      if (!remote || remote.updatedAt === 0) {
        applyBotStatus(bot, "idle", "", office.scene);
        idle++;
        continue;
      }
      const allowed: VisualState[] = ["working", "waiting", "error", "done", "idle", "pause"];
      const state = (allowed.includes(remote.state as VisualState) ? remote.state : "idle") as VisualState;
      const handoff = /übergabe|handoff|leitung/i.test(remote.text || "");
      applyBotStatus(bot, state, remote.text || "", office.scene, { handoff });
      if (state === "working") working++;
      else if (state === "waiting") waiting++;
      else idle++;
    }
    livePill.textContent = `${working} working · ${waiting} waiting · ${idle} idle`;
  }

  // Usage
  const u = data.usage;
  if (u.remainingPercent == null && !u.remainingLabel) {
    usageMain.textContent = "no data yet";
    usageMeta.textContent = "";
  } else {
    usageMain.textContent = u.remainingLabel || (u.remainingPercent != null ? `${u.remainingPercent}% left` : "no data yet");
    usageMeta.textContent = u.updatedAt ? `as of ${new Date(u.updatedAt).toLocaleTimeString()}` : "";
  }
}

async function poll() {
  try {
    const res = await fetch("/api/state");
    if (res.status === 401) return;
    const data = await res.json();
    applySnapshot(data);
  } catch {}
}

function init() {
  office = createOffice(canvas);
  bots = createBots(office.scene);
  setLeisureSpots(office.amenities.leisureSpots);
  ensureOverlays();

  daylight = resolveDaylight(safeStorage("get"));
  const applyDaylight = () => {
    office?.setDaylight(daylight);
    document.body.dataset.daylight = daylight;
  };
  applyDaylight();

  // Only Night button
  const btnTheme = document.createElement("button");
  btnTheme.className = "theme-btn";
  btnTheme.textContent = "Night";
  btnTheme.addEventListener("click", () => {
    daylight = toggleDaylight(daylight);
    safeStorage("set", daylight);
    applyDaylight();
  });
  document.body.appendChild(btnTheme);

  function loop() {
    requestAnimationFrame(loop);
    const now = performance.now();
    const dt = 0.016;
    if (bots && office) {
      for (const bot of bots.values()) updateBotMotion(bot, dt);
      updateIdleLeisure(bots, now);
      updateResearchScreens(office.researchScreens, now / 1000);
      blinkServers(office.serverLights, now / 1000);
      office.tick(dt, now);
      office.render();
      projectOverlays();
    }
  }
  loop();

  window.addEventListener("resize", () => office?.resize());
  setInterval(poll, 4000);
  poll();
}

init();
