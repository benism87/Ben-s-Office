import * as THREE from "three";
import { TEAM, deskPosition, loungePosition, type TeamMember, type BotId } from "../team";
import type { LeisureSpot } from "./amenities";

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export type VisualState = "working" | "waiting" | "error" | "done" | "idle" | "pause";

export interface BotRuntime {
  id: BotId;
  member: TeamMember;
  group: THREE.Group;
  state: VisualState;
  text: string;
  target: THREE.Vector3;
  walking: boolean;
  seated: boolean;
  handoff: boolean;
  leisureId: string | null;
  leisureUntil: number;
}

function matte(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.04,
    flatShading: false,
    ...opts,
  });
}

function accessoryMesh(kind: TeamMember["accessory"]): THREE.Object3D {
  const g = new THREE.Group();
  if (kind === "headset") {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.022, 8, 20, Math.PI), matte(0xf97316));
    band.rotation.z = Math.PI / 2;
    band.position.y = 0.7;
    g.add(band);
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), matte(0xf97316)).translateX(-0.18).translateY(0.6));
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), matte(0xf97316)).translateX(0.18).translateY(0.6));
  } else if (kind === "envelope") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.15), matte(0xfbbf24)).translateY(0.55));
  } else if (kind === "magnifier") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 16), matte(0x38bdf8));
    ring.position.y = 0.62;
    g.add(ring);
  } else if (kind === "bulb") {
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), matte(0xfde047, { emissive: 0xfde047, emissiveIntensity: 0.4 })).translateY(0.65));
  } else if (kind === "router") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.1), matte(0x22c55e)).translateY(0.58));
  } else if (kind === "palette") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.14), matte(0xa855f7)).translateY(0.55));
  } else if (kind === "caliper") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.04), matte(0x94a3b8)).translateY(0.55));
  } else if (kind === "refresh") {
    g.add(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.015, 6, 12, Math.PI * 1.5), matte(0xf59e0b)).translateY(0.62));
  } else if (kind === "folder") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.13), matte(0xec4899)).translateY(0.55));
  } else if (kind === "code") {
    g.add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.12), matte(0x4f46e5)).translateY(0.55));
  }
  return g;
}

function buildBlob(member: TeamMember): THREE.Group {
  const g = new THREE.Group();
  const bodyColor = member.color;
  const skin = 0xffdbac;

  // Legs
  const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.42, 8), matte(0x1e293b));
  legL.position.set(-0.09, 0.21, 0);
  g.add(legL);
  const legR = legL.clone();
  legR.position.x = 0.09;
  g.add(legR);

  // Torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.38, 10), matte(bodyColor));
  torso.position.y = 0.58;
  g.add(torso);

  // Arms
  const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.36, 8), matte(skin));
  armL.position.set(-0.22, 0.58, 0);
  armL.rotation.z = 0.15;
  g.add(armL);
  const armR = armL.clone();
  armR.position.x = 0.22;
  armR.rotation.z = -0.15;
  g.add(armR);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), matte(skin));
  head.position.y = 0.92;
  g.add(head);

  // Eyes
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), matte(0x1e293b));
  eyeL.position.set(-0.055, 0.94, 0.13);
  g.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.055;
  g.add(eyeR);

  // Simple hair
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), matte(0x3f2e1f));
  hair.position.y = 0.98;
  g.add(hair);

  g.add(accessoryMesh(member.accessory));
  return g;
}

const leisureSpots: LeisureSpot[] = [];

export function setLeisureSpots(spots: LeisureSpot[]) {
  leisureSpots.length = 0;
  leisureSpots.push(...spots);
}

function sendToDesk(bot: BotRuntime) {
  const d = deskPosition(bot.member);
  bot.target.set(d.x, 0, d.z);
  bot.leisureId = null;
  bot.leisureUntil = 0;
}

function sendToLeisure(bot: BotRuntime, now = performance.now()) {
  if (!leisureSpots.length) return;
  const spot = leisureSpots[Math.floor(Math.random() * leisureSpots.length)];
  bot.target.set(spot.x, 0, spot.z);
  bot.leisureId = spot.id;
  bot.leisureUntil = now + 12000 + Math.random() * 18000;
}

export function createBots(scene: THREE.Scene): Map<BotId, BotRuntime> {
  const bots = new Map<BotId, BotRuntime>();
  for (const member of TEAM) {
    const group = buildBlob(member);
    const desk = deskPosition(member);
    group.position.set(desk.x, 0, desk.z);
    scene.add(group);
    bots.set(member.id, {
      id: member.id,
      member,
      group,
      state: "idle",
      text: "",
      target: new THREE.Vector3(desk.x, 0, desk.z),
      walking: false,
      seated: false,
      handoff: false,
      leisureId: null,
      leisureUntil: 0,
    });
  }
  return bots;
}

let statusListener: ((bot: BotRuntime, state: VisualState, text: string) => void) | null = null;
export function onBotStatus(fn: typeof statusListener) {
  statusListener = fn;
}

export function applyBotStatus(bot: BotRuntime, state: VisualState, text: string, scene: THREE.Scene, opts: { handoff?: boolean } = {}) {
  const prev = bot.state;
  bot.state = state;
  bot.text = text;
  statusListener?.(bot, state, text);
  bot.handoff = !!opts.handoff;

  if (state === "pause" || state === "idle") {
    if (prev !== state || !bot.leisureId) {
      sendToLeisure(bot);
    }
    return;
  }

  sendToDesk(bot);
}

export function updateBotMotion(bot: BotRuntime, dt: number) {
  const g = bot.group;
  const dx = bot.target.x - g.position.x;
  const dz = bot.target.z - g.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.06) {
    bot.walking = true;
    const step = Math.min(dist, 2.2 * dt);
    g.position.x += (dx / dist) * step;
    g.position.z += (dz / dist) * step;
    g.rotation.y = Math.atan2(dx, dz);
  } else {
    bot.walking = false;
    g.position.y = bot.state === "idle" || bot.state === "pause" ? 0.02 : 0;
    if (bot.state === "working" || bot.state === "waiting") bot.seated = true;
  }
}

export function updateIdleLeisure(bots: Map<BotId, BotRuntime>, now: number) {
  if (!leisureSpots.length) return;
  for (const bot of bots.values()) {
    if (bot.state !== "pause" && bot.state !== "idle") {
      if (bot.leisureId) {
        bot.leisureId = null;
        bot.leisureUntil = 0;
      }
      continue;
    }
    if (bot.walking) continue;
    if (bot.leisureId && now < bot.leisureUntil) continue;
    sendToLeisure(bot, now);
  }
}

export function headWorldPosition(bot: BotRuntime, out: THREE.Vector3) {
  out.set(bot.group.position.x, bot.group.position.y + 1.35, bot.group.position.z);
  return out;
}
