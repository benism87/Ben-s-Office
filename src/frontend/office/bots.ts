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
    g.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), matte(0xf97316))
        .translateX(-0.18)
        .translateY(0.6),
    );
    g.add(
      new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), matte(0xf97316))
        .translateX(0.18)
        .translateY(0.6),
    );
  } else if (kind === "envelope") {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.03), matte(0xf1f5f9));
    e.position.set(0.24, 0.38, 0.18);
    g.add(e);
  } else if (kind === "magnifier") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 16), matte(0xe2e8f0));
    ring.position.set(0.26, 0.4, 0.16);
    g.add(ring);
  } else if (kind === "bulb") {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 12, 10),
      matte(0xfde68a, {
        emissive: 0xfbbf24,
        emissiveIntensity: 0.35,
      }),
    );
    bulb.position.set(0.24, 0.48, 0.14);
    g.add(bulb);
  } else if (kind === "router") {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.12), matte(0x475569));
    r.position.set(0.24, 0.36, 0.16);
    g.add(r);
  } else if (kind === "palette") {
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.09, 16), matte(0xf8fafc));
    p.rotation.x = -Math.PI / 2.4;
    p.position.set(0.24, 0.36, 0.16);
    g.add(p);
  } else if (kind === "caliper") {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 0.03), matte(0xe2e8f0));
    bar.position.set(0.24, 0.38, 0.16);
    g.add(bar);
  } else if (kind === "refresh") {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.018, 8, 18, Math.PI * 1.55),
      matte(0x0ea5e9, { emissive: 0x0284c7, emissiveIntensity: 0.25 }),
    );
    ring.position.set(0.26, 0.42, 0.16);
    g.add(ring);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.07, 6), matte(0x38bdf8));
    tip.position.set(0.33, 0.48, 0.16);
    tip.rotation.z = -0.8;
    g.add(tip);
  } else if (kind === "folder") {
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.04), matte(0xf59e0b));
    f.position.set(0.24, 0.38, 0.16);
    g.add(f);
    const tab = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 0.015), matte(0xf8fafc));
    tab.position.set(0.21, 0.47, 0.18);
    g.add(tab);
  } else if (kind === "code") {
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.03), matte(0xa5b4fc));
    left.position.set(0.18, 0.42, 0.16);
    left.rotation.z = 0.45;
    g.add(left);
    const left2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.03), matte(0xa5b4fc));
    left2.position.set(0.18, 0.32, 0.16);
    left2.rotation.z = -0.45;
    g.add(left2);
    const slash = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.2, 0.03), matte(0x818cf8));
    slash.position.set(0.28, 0.38, 0.16);
    slash.rotation.z = -0.45;
    g.add(slash);
    const right = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.03), matte(0xa5b4fc));
    right.position.set(0.38, 0.42, 0.16);
    right.rotation.z = -0.45;
    g.add(right);
    const right2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.14, 0.03), matte(0xa5b4fc));
    right2.position.set(0.38, 0.32, 0.16);
    right2.rotation.z = 0.45;
    g.add(right2);
  }
  return g;
}

function buildBlob(member: TeamMember): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = matte(member.color);
  const skin = matte(0xffd7b5, { roughness: 0.65 });
  const dark = matte(0x2a2a2a);

  const legGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.38, 10);
  const leftLeg = new THREE.Mesh(legGeo, dark);
  leftLeg.position.set(-0.09, 0.19, 0);
  leftLeg.castShadow = true;
  g.add(leftLeg);
  const rightLeg = new THREE.Mesh(legGeo, dark);
  rightLeg.position.set(0.09, 0.19, 0);
  rightLeg.castShadow = true;
  g.add(rightLeg);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.42, 12), bodyMat);
  torso.position.y = 0.52;
  torso.castShadow = true;
  g.add(torso);

  const armGeo = new THREE.CylinderGeometry(0.05, 0.055, 0.32, 8);
  const leftArm = new THREE.Mesh(armGeo, bodyMat);
  leftArm.position.set(-0.22, 0.52, 0);
  leftArm.rotation.z = 0.25;
  leftArm.castShadow = true;
  g.add(leftArm);
  const rightArm = new THREE.Mesh(armGeo, bodyMat);
  rightArm.position.set(0.22, 0.52, 0);
  rightArm.rotation.z = -0.25;
  rightArm.castShadow = true;
  g.add(rightArm);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), skin);
  head.position.y = 0.82;
  head.castShadow = true;
  g.add(head);

  const eyeWhite = matte(0xffffff, { roughness: 0.4 });
  const pupil = matte(0x1a1a1a);
  for (const sx of [-0.06, 0.06]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), eyeWhite);
    eye.position.set(sx, 0.84, 0.15);
    g.add(eye);
    const p = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), pupil);
    p.position.set(sx, 0.84, 0.19);
    g.add(p);
  }

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.19, 12, 10),
    matte(0x3a2a1a, { roughness: 0.8 }),
  );
  hair.scale.set(1, 0.55, 1);
  hair.position.y = 0.92;
  g.add(hair);

  g.add(accessoryMesh(member.accessory));
  return g;
}

let leisureSpots: LeisureSpot[] = [];

export function setLeisureSpots(spots: LeisureSpot[]) {
  leisureSpots = spots;
}

function pickLeisureSpot(preferKind?: LeisureSpot["kind"]): LeisureSpot | null {
  if (!leisureSpots.length) return null;
  const preferred = preferKind ? leisureSpots.filter((s) => s.kind === preferKind) : [];
  const pool = preferred.length ? preferred : leisureSpots;
  return pool[Math.floor(Math.random() * pool.length)];
}

function sendToDesk(bot: BotRuntime) {
  const desk = deskPosition(bot.member);
  bot.target.set(desk.x, 0, desk.z + 0.55);
  bot.walking = true;
  bot.seated = false;
  bot.leisureId = null;
  bot.leisureUntil = 0;
}

function sendToLeisure(bot: BotRuntime, now = performance.now()) {
  const spot = pickLeisureSpot("coffee") ?? pickLeisureSpot();
  if (spot) {
    bot.leisureId = spot.id;
    bot.leisureUntil = now + 10000 + Math.random() * 14000;
    bot.target.set(spot.x, 0, spot.z);
  } else {
    const lp = loungePosition(bot.member);
    bot.leisureId = "lounge-home";
    bot.leisureUntil = now + 12000;
    bot.target.set(lp.x, 0, lp.z);
  }
  bot.walking = true;
  bot.seated = false;
}

export function createBots(scene: THREE.Scene): Map<BotId, BotRuntime> {
  const map = new Map<BotId, BotRuntime>();
  for (const member of TEAM) {
    const group = buildBlob(member);
    const desk = deskPosition(member);
    group.position.set(desk.x, 0, desk.z + 0.55);
    scene.add(group);
    map.set(member.id, {
      id: member.id,
      member,
      group,
      state: "idle",
      text: "",
      target: new THREE.Vector3(desk.x, 0, desk.z + 0.55),
      walking: false,
      seated: false,
      handoff: false,
      leisureId: null,
      leisureUntil: 0,
    });
  }
  return map;
}

type StatusListener = (bot: BotRuntime, state: VisualState, text: string) => void;
let statusListener: StatusListener | null = null;

export function onBotStatus(fn: StatusListener | null) {
  statusListener = fn;
}

export function applyBotStatus(
  bot: BotRuntime,
  state: VisualState,
  text: string,
  _scene: THREE.Scene,
  opts: { handoff?: boolean } = {},
) {
  const prev = bot.state;
  bot.state = state;
  bot.text = text;
  statusListener?.(bot, state, text);
  bot.handoff = !!opts.handoff;

  if (state === "pause") {
    if (prev !== "pause" || !bot.leisureId) {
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
    if (bot.state !== "pause") {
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
  out.set(bot.group.position.x, bot.group.position.y + 0.85, bot.group.position.z);
  return out;
}
