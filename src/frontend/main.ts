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

/** Static demo build (`npm run build:demo`): no Worker, no login, simulated bots only. */
const DEMO = import.meta.env.MODE === "demo";
if (DEMO) document.body.classList.add("demo");

const loginEl = document.getElementById("login")!;
const appEl = document.getElementById("app")!;
const form = document.getElementById("login-form") as HTMLFormElement;
const passwordInput = document.getElementById("password") as HTMLInputElement;
const loginError = document.getElementById("login-error")!;
const livePill = document.getElementById("live-pill")!;
const countsEl = document.getElementById("counts")!;
const feedWarn = document.getElementById("feed-warn")!;
const usageMain = document.getElementById("usage-main")!;
const usageMeta = document.getElementById("usage-meta")!;
const btnSim = document.getElementById("btn-simulate") as HTMLButtonElement;
const btnTheme = document.getElementById("btn-theme") as HTMLButtonElement;
const btnLang = document.getElementById("btn-lang") as HTMLButtonElement;
const urlState = parseUrlState(location.search);
initLang(urlState.lang);
const activityFeed = createActivityFeed(document.getElementById("activity-list")!);
onBotStatus((bot, state, text) => activityFeed.record(bot.id, state, text));
// Mobile: activity list starts collapsed below the scene.
if (window.matchMedia("(max-width: 900px)").matches)
  document.getElementById("activity")?.removeAttribute("open");
const simBadge = document.getElementById("sim-badge")!;
const tooltip = document.getElementById("tooltip")!;
const canvas = document.getElementById("office") as HTMLCanvasElement;
const overlaysRoot = document.getElementById("overlays")!;

let office: ReturnType<typeof createOffice> | null = null;
const demoOverrides = createDemoOverrides();
let demoPanel: DemoPanelApi | null = null;

function safeStorage(op: "get"): string | null;
function safeStorage(op: "set", value: string): void;
function safeStorage(op: "get" | "set", value?: string): string | null | void {
  try {
    if (op === "get") return localStorage.getItem(DAYLIGHT_STORAGE_KEY);
    localStorage.setItem(DAYLIGHT_STORAGE_KEY, value ?? "");
  } catch {
    return null;
  }
}
let bots: Map<BotId, BotRuntime> | null = null;
let sim: ReturnType<typeof createSimulator> | null = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const tmp = new THREE.Vector3();
const overlayEls = new Map<BotId, HTMLDivElement>();

async function api(path: string, init?: RequestInit) {
  return fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers || {}) },
  });
}

function showLogin() {
  loginEl.classList.remove("hidden");
  appEl.classList.add("hidden");
}
function showApp() {
  loginEl.classList.add("hidden");
  appEl.classList.remove("hidden");
}

function formatBerlinTime(ts: number | null | undefined): string {
  if (!ts) return "–";
  return new Intl.DateTimeFormat(getLocale(), {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

function formatBerlinStamp(ts: number | null | undefined): string {
  if (!ts) return "";
  return new Intl.DateTimeFormat(getLocale(), {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

function icoClass(state: VisualState): string {
  if (state === "working") return "work";
  if (state === "waiting") return "wait";
  if (state === "error") return "err";
  if (state === "pause") return "pause";
  return "ok";
}
/** Font-independent pill icons (inline SVG, no emoji or symbol glyphs). */
const ICO_SVG: Record<string, string> = {
  working:
    '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M9 1 3.5 9H8l-1 6 5.5-8H8z" fill="currentColor"/></svg>',
  waiting:
    '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><circle cx="3.5" cy="8" r="1.6" fill="currentColor"/><circle cx="8" cy="8" r="1.6" fill="currentColor"/><circle cx="12.5" cy="8" r="1.6" fill="currentColor"/></svg>',
  error:
    '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="7" y="3" width="2" height="6.5" rx="1" fill="currentColor"/><circle cx="8" cy="12.3" r="1.2" fill="currentColor"/></svg>',
  pause:
    '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M3 5h8v4a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3z" fill="currentColor"/><path d="M11 6h1.2a1.8 1.8 0 0 1 0 3.6H11" fill="none" stroke="currentColor" stroke-width="1.3"/></svg>',
  idle: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m3.5 8.5 3 3 6-6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function icoSvg(state: string): string {
  return ICO_SVG[state] ?? ICO_SVG.idle;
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

/**
 * Screen-space labels with collision layout:
 * measure pill+bubble boxes, separate vertically (prefer up) then laterally,
 * draw a dashed leader from label toward the bot anchor.
 * Never leave two pills overlapping.
 */
function projectOverlays() {
  if (!office || !bots) return;
  const rect = canvas.getBoundingClientRect();
  const w = rect.width;
  const h = rect.height;
  const bubbleIds = pickBubbleIds();

  type Pt = {
    id: string;
    el: HTMLDivElement;
    ax: number;
    ay: number; // bot anchor (head)
    x: number;
    y: number; // label bottom-center (anchor of transform -50%,-100%)
    pw: number;
    ph: number; // label box size
    hide: boolean;
  };
  const pts: Pt[] = [];

  for (const bot of bots.values()) {
    const el = overlayEls.get(bot.id);
    if (!el) continue;
    syncOverlayContent(bot, bubbleIds);
    // Reset stem before measure so absolute leader length doesn't affect layout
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
    pts.push({
      id: bot.id,
      el,
      ax,
      ay,
      x: ax,
      y: ay - 10,
      pw: bw,
      ph: bh,
      hide,
    });
  }

  const visible = pts.filter((p) => !p.hide);
  const pad = 8;
  const maxDist = Math.min(260, Math.max(140, h * 0.52));

  const boxOf = (p: Pt) => ({
    L: p.x - p.pw / 2 - pad,
    R: p.x + p.pw / 2 + pad,
    T: p.y - p.ph - pad,
    B: p.y + pad,
  });

  // Iterative AABB separation — push UP first, then sideways; allow slight below-anchor
  for (let pass = 0; pass < 28; pass++) {
    visible.sort((a, b) => a.ay - b.ay || a.ax - b.ax || a.id.localeCompare(b.id));
    let moved = false;
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const a = visible[i];
        const b = visible[j];
        const A = boxOf(a);
        const B = boxOf(b);
        const overlapX = Math.min(A.R, B.R) - Math.max(A.L, B.L);
        const overlapY = Math.min(A.B, B.B) - Math.max(A.T, B.T);
        if (overlapX <= 0 || overlapY <= 0) continue;

        // Vertical if boxes share similar X, else lateral; bias vertical for stacks
        const preferVertical = overlapY <= overlapX + 14;
        if (preferVertical) {
          const push = overlapY + 1;
          // Always lift the higher (smaller screen-y) label further up — never undo by clamping down later
          if (a.y - a.ph / 2 <= b.y - b.ph / 2) {
            a.y -= push;
          } else {
            b.y -= push;
          }
          // If still likely stuck (very similar ay), also nudge sideways a bit
          if (Math.abs(a.ax - b.ax) < 36) {
            const side = overlapX * 0.25 + 2;
            if (a.ax <= b.ax) {
              a.x -= side;
              b.x += side;
            } else {
              a.x += side;
              b.x -= side;
            }
          }
        } else {
          const push = overlapX / 2 + 1;
          if (a.ax <= b.ax) {
            a.x -= push;
            b.x += push;
          } else {
            a.x += push;
            b.x -= push;
          }
        }
        moved = true;
      }
    }
    for (const p of visible) {
      const dx = p.x - p.ax;
      const dy = p.y - p.ay;
      const dist = Math.hypot(dx, dy);
      if (dist > maxDist) {
        p.x = p.ax + (dx / dist) * maxDist;
        p.y = p.ay + (dy / dist) * maxDist;
      }
      // Soft preference: keep label mostly above, but allow up to ~half pill below for fan-out
      if (p.y > p.ay + p.ph * 0.35) p.y = p.ay + p.ph * 0.35;
      p.x = Math.min(w - p.pw / 2 - 4, Math.max(p.pw / 2 + 4, p.x));
      p.y = Math.min(h - 6, Math.max(p.ph + 6, p.y));
    }
    if (!moved) break;
  }

  // Final hard resolve: if any pair still overlaps, force stack upward
  for (let guard = 0; guard < 8; guard++) {
    let dirty = false;
    visible.sort((a, b) => a.y - b.y || a.x - b.x);
    for (let i = 0; i < visible.length; i++) {
      for (let j = i + 1; j < visible.length; j++) {
        const a = visible[i];
        const b = visible[j];
        const A = boxOf(a);
        const B = boxOf(b);
        const overlapX = Math.min(A.R, B.R) - Math.max(A.L, B.L);
        const overlapY = Math.min(A.B, B.B) - Math.max(A.T, B.T);
        if (overlapX <= 0 || overlapY <= 0) continue;
        // Force the upper one (a, smaller y) further up
        a.y -= overlapY + 1;
        if (a.y < a.ph + 6) {
          // can't go higher — shove both sideways from anchors
          const side = overlapX / 2 + 4;
          if (a.ax <= b.ax) {
            a.x -= side;
            b.x += side;
          } else {
            a.x += side;
            b.x -= side;
          }
          a.x = Math.min(w - a.pw / 2 - 4, Math.max(a.pw / 2 + 4, a.x));
          b.x = Math.min(w - b.pw / 2 - 4, Math.max(b.pw / 2 + 4, b.x));
        }
        dirty = true;
      }
    }
    if (!dirty) break;
  }

  for (const p of pts) {
    if (p.hide) {
      p.el.style.opacity = "0";
      continue;
    }
    p.el.style.opacity = "1";
    p.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;

    const stem = p.el.querySelector(".bot-stem") as HTMLElement;
    if (!stem) continue;
    const dx = p.ax - p.x;
    const dy = p.ay - p.y;
    const len = Math.hypot(dx, dy);
    if (len > 12) {
      stem.classList.add("leader");
      stem.style.height = `${Math.min(96, len)}px`;
      // stem local +Y is down; rotate toward anchor (CSS +rotate = clockwise, Y-down)
      const angle = (Math.atan2(dx, dy) * 180) / Math.PI;
      stem.style.transform = `translateX(-50%) rotate(${-angle}deg)`;
      stem.style.opacity = "1";
    } else {
      stem.classList.remove("leader");
      stem.style.height = "8px";
      stem.style.transform = "translateX(-50%)";
      stem.style.opacity = "0.65";
    }
  }
}

let lastSnapshot: Parameters<typeof applySnapshot>[0] | null = null;

function applySnapshot(data: {
  agents: Record<string, { agent: string; state: string; text: string; updatedAt: number }>;
  usage: {
    remainingPercent: number | null;
    remainingLabel: string | null;
    resetsAt: string | null;
    updatedAt: number | null;
  };
  feed: { quietWarning: boolean; feedOk: boolean };
  serverTime: number;
}) {
  if (!bots || !office) return;
  lastSnapshot = data;

  if (!sim?.active) {
    for (const member of TEAM) {
      const bot = bots.get(member.id)!;
      const aliasKeys = Object.entries(AGENT_ALIASES)
        .filter(([, id]) => id === member.id)
        .map(([k]) => k);
      const remote =
        data.agents[member.id] ||
        data.agents[
          Object.keys(data.agents).find((k) => {
            const lk = k.toLowerCase();
            return (
              lk === member.id.toLowerCase() || lk === member.label.toLowerCase() || aliasKeys.includes(lk)
            );
          }) || ""
        ];
      if (!remote || remote.updatedAt === 0) {
        applyBotStatus(bot, "idle", "", office.scene);
        continue;
      }
      const allowed: VisualState[] = ["working", "waiting", "error", "done", "idle", "pause"];
      const state = (allowed.includes(remote.state as VisualState) ? remote.state : "idle") as VisualState;
      const handoff = /übergabe|handoff|leitung/i.test(remote.text || "");
      applyBotStatus(bot, state, remote.text || "", office.scene, { handoff });
    }
  }

  let working = 0,
    waiting = 0,
    idle = 0,
    error = 0,
    pause = 0;
  for (const member of TEAM) {
    const st = bots.get(member.id)!.state;
    if (st === "working") working++;
    else if (st === "waiting") waiting++;
    else if (st === "error") error++;
    else if (st === "pause") pause++;
    else idle++;
  }
  countsEl.textContent = [
    t("counts.working", { n: working }),
    t("counts.waiting", { n: waiting }),
    t("counts.idle", { n: idle }),
    pause ? t("counts.pause", { n: pause }) : "",
    error ? t("counts.error", { n: error }) : "",
  ]
    .filter(Boolean)
    .join(" · ");

  livePill.textContent = t("live.asOf", { time: formatBerlinTime(data.serverTime) });
  if (data.feed.quietWarning || !data.feed.feedOk) {
    livePill.classList.add("warn-pill");
    feedWarn.classList.remove("hidden");
    feedWarn.textContent = data.feed.feedOk ? t("feed.quiet") : t("feed.error");
  } else {
    livePill.classList.remove("warn-pill");
    feedWarn.classList.add("hidden");
  }

  const u = data.usage;
  if (u.remainingPercent == null && !u.remainingLabel) {
    usageMain.textContent = t("usage.none");
    usageMeta.textContent = "";
    office.setUsageTexture(null);
  } else {
    const pctStr =
      u.remainingPercent != null
        ? t("usage.left", { n: u.remainingPercent.toLocaleString(getLocale(), { maximumFractionDigits: 1 }) })
        : null;
    const main = [u.remainingLabel || pctStr, u.resetsAt ? t("usage.reset", { value: u.resetsAt }) : null]
      .filter(Boolean)
      .join(" · ");
    usageMain.textContent = main || t("usage.none");
    usageMeta.textContent = u.updatedAt ? t("usage.asOf", { stamp: formatBerlinStamp(u.updatedAt) }) : "";
    office.setUsageTexture(u.remainingPercent);
  }

  office.setDashboard({
    remainingPercent: u.remainingPercent,
    remainingLabel: u.remainingLabel,
    resetsAt: u.resetsAt,
    working,
    waiting,
    idle,
    clockLabel: formatBerlinTime(data.serverTime),
  });
}

async function poll() {
  try {
    const res = await api("/api/state");
    if (res.status === 401) {
      showLogin();
      return;
    }
    if (!res.ok) throw new Error("state " + res.status);
    applySnapshot(await res.json());
  } catch {
    livePill.classList.add("warn-pill");
    feedWarn.classList.remove("hidden");
    feedWarn.textContent = t("feed.error");
  }
}

function startOffice() {
  if (office) return;
  office = createOffice(canvas);
  bots = createBots(office.scene);
  setLeisureSpots(office.amenities.leisureSpots);
  (window as unknown as { __botOffice: unknown }).__botOffice = { office, bots };
  ensureOverlays();
  sim = createSimulator(bots, office.scene, (active) => {
    simBadge.classList.toggle("hidden", !active);
    btnSim.classList.toggle("active", active);
    btnSim.textContent = active ? t("sim.stop") : t("sim.start");
    demoPanel?.setAutoActive(active);
  });

  window.addEventListener("resize", () => office?.resize());
  requestAnimationFrame(() => {
    office?.resize();
    requestAnimationFrame(() => office?.resize());
  });

  canvas.addEventListener("pointermove", (ev) => {
    if (!office || !bots) return;
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, office.camera);
    let hit: BotRuntime | null = null;
    for (const bot of bots.values()) {
      const objs: THREE.Object3D[] = [];
      bot.group.traverse((o) => objs.push(o));
      if (raycaster.intersectObjects(objs, false).length) {
        hit = bot;
        break;
      }
    }
    if (hit) {
      tooltip.classList.remove("hidden");
      tooltip.textContent = formatTooltip(hit.member, bots.get(hit.member.id));
      tooltip.style.left = `${ev.clientX - rect.left}px`;
      tooltip.style.top = `${ev.clientY - rect.top}px`;
    } else tooltip.classList.add("hidden");
  });
  canvas.addEventListener("pointerleave", () => tooltip.classList.add("hidden"));

  let daylight: DaylightMode = resolveDaylight(urlState.theme ?? safeStorage("get"), new Date().getHours());
  const applyDaylight = () => {
    office?.setDaylight(daylight);
    btnTheme.textContent = daylight === "night" ? t("theme.toDay") : t("theme.toNight");
    btnTheme.setAttribute("aria-pressed", String(daylight === "night"));
    document.body.dataset.daylight = daylight;
  };
  applyDaylight();
  btnLang.addEventListener("click", () => {
    setLang(toggleLang(getLang()));
    syncUrl({ lang: getLang() });
  });
  onLangChange(() => {
    activityFeed.rerender();
    office?.refreshLabels();
    applyDaylight();
    btnSim.textContent = sim?.active ? t("sim.stop") : t("sim.start");
    if (DEMO) demoTick();
    else if (lastSnapshot) applySnapshot(lastSnapshot);
  });
  btnTheme.addEventListener("click", () => {
    daylight = toggleDaylight(daylight);
    safeStorage("set", daylight);
    syncUrl({ theme: daylight });
    applyDaylight();
  });

  btnSim.addEventListener("click", () => {
    if (!sim) return;
    if (sim.active) sim.stop();
    else sim.start();
  });
  if (DEMO) {
    demoPanel = initDemoPanel({
      overrides: demoOverrides,
      isAutoActive: () => !!sim?.active,
      startAuto: () => sim?.start(),
      stopAuto: () => sim?.stop(),
      refresh: demoTick,
    });
  }
  if (DEMO || new URLSearchParams(location.search).get("simulate") === "1") sim.start();

  let last = performance.now();
  function frame(now: number) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (office && bots) {
      sim?.tick(now);
      updateIdleLeisure(bots, now);
      for (const bot of bots.values()) updateBotMotion(bot, dt);
      office.tick(dt, now);
      updateResearchScreens(office.researchScreens, now / 1000);
      blinkServers(office.serverLights, now / 1000);
      office.render();
      projectOverlays();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  if (DEMO) {
    demoTick();
    window.setInterval(demoTick, 1000);
  } else {
    poll();
    window.setInterval(poll, 5000);
  }
}

/** Demo only: feed the dashboard with synthetic data instead of /api/state. */
function demoTick() {
  const now = Date.now();
  applySnapshot({
    agents: demoOverrides.toAgents(),
    usage: { remainingPercent: 72, remainingLabel: t("usage.demo"), resetsAt: null, updatedAt: now },
    feed: { quietWarning: false, feedOk: true },
    serverTime: now,
  });
  livePill.textContent = t("live.demo");
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.hidden = true;
  const res = await api("/api/login", {
    method: "POST",
    body: JSON.stringify({ password: passwordInput.value }),
  });
  if (!res.ok) {
    loginError.hidden = false;
    loginError.textContent = t("login.wrong");
    return;
  }
  passwordInput.value = "";
  showApp();
  startOffice();
});

if (DEMO) {
  showApp();
  startOffice();
} else
  (async () => {
    try {
      const res = await api("/api/session");
      const data = (await res.json()) as { authenticated?: boolean };
      if (data.authenticated) {
        showApp();
        startOffice();
      } else showLogin();
    } catch {
      showLogin();
    }
  })();
