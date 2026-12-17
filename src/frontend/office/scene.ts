import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { getLang, t as tr, type MessageKey } from "../i18n";
import { DAYLIGHT_PRESETS, type DaylightMode } from "./daylight";
import { MODULES, MODULE_SIZE, moduleCenter, officeBounds, TEAM, type OfficeModule } from "../team";
import { createAmenities, type AmenitiesHandles, type DashboardData } from "./amenities";
import { buildWorkplace } from "./workplaces";
import { buildKitchen } from "./kitchen";

export type { DashboardData };

function mat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.82,
    metalness: 0.04,
    flatShading: false,
    ...opts,
  });
}

function box(w: number, h: number, d: number, color: number, x: number, y: number, z: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function woodFloorTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#e8d4b0";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 36) {
    const shade = 200 + ((y * 11) % 30);
    ctx.fillStyle = `rgb(${shade},${shade - 35},${shade - 75})`;
    ctx.fillRect(0, y, 512, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const labelTextures = new Set<THREE.CanvasTexture>();
const labelRepainters: Array<() => void> = [];
const drawnLabels = new Map<THREE.CanvasTexture, string>();

function registerLabel(tex: THREE.CanvasTexture, repaint: () => void) {
  labelTextures.add(tex);
  labelRepainters.push(repaint);
  repaint();
}

function carpetLabel(getText: () => string, free = false): THREE.Mesh {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  registerLabel(tex, () => {
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = free ? "rgba(60,70,80,0.55)" : "rgba(30,35,40,0.62)";
    ctx.font = "700 48px Segoe UI, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const text = getText().toUpperCase();
    drawnLabels.set(tex, text);
    ctx.fillText(text, 256, 64);
    tex.needsUpdate = true;
  });
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(MODULE_SIZE * 0.72, MODULE_SIZE * 0.18),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function plant(x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * scale, 0.19 * scale, 0.22 * scale, 12), mat(0xb8956a, { roughness: 0.7 }));
  pot.position.y = 0.11 * scale;
  pot.castShadow = true;
  g.add(pot);
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.3 * scale, 16, 12), mat(0x4a7c3f, { roughness: 0.75 }));
  crown.position.y = 0.45 * scale;
  crown.scale.set(1.15, 1.05, 1.15);
  crown.castShadow = true;
  g.add(crown);
  g.position.set(x, 0, z);
  return g;
}

function chair(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.42, 0.05, 0.42, 0x2a2a2a, 0, 0.44, 0));
  g.add(box(0.42, 0.46, 0.05, 0x1a1a1a, 0, 0.68, -0.18));
  for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]] as [number, number][]) {
    g.add(box(0.04, 0.42, 0.04, 0x3a3a3a, lx, 0.21, lz));
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function deskWithMonitor(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.4, 0.06, 0.7, 0xc4a574, 0, 0.74, 0, { roughness: 0.65 }));
  for (const [lx, lz] of [[-0.58, -0.28], [0.58, -0.28], [-0.58, 0.28], [0.58, 0.28]] as [number, number][]) {
    g.add(box(0.055, 0.74, 0.055, 0x8b6914, lx, 0.37, lz));
  }
  g.add(box(0.58, 0.4, 0.04, 0x1e293b, 0, 1.08, -0.24));
  g.add(box(0.5, 0.32, 0.02, 0x0f172a, 0, 1.08, -0.21, { emissive: 0x1a2332, emissiveIntensity: 0.5 }));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function serverRack(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.6, 1.65, 0.5, 0x1e293b, 0, 0.82, 0));
  for (let i = 0; i < 6; i++) {
    g.add(box(0.52, 0.06, 0.02, 0x22c55e, 0, 0.38 + i * 0.21, 0.25, { emissive: 0x16a34a, emissiveIntensity: 0.6 }));
  }
  g.position.set(x, 0, z);
  return g;
}

function glassPanel(w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  return box(w, h, d, 0xb8d4ea, x, y, z, { transparent: true, opacity: 0.3, roughness: 0.1, metalness: 0.15, depthWrite: false });
}

function sofa(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.65, 0.38, 0.75, 0x5a6a7a, 0, 0.3, 0));
  g.add(box(1.65, 0.5, 0.2, 0x4a5a6a, 0, 0.58, -0.28));
  g.add(box(0.2, 0.38, 0.75, 0x4a5a6a, -0.72, 0.42, 0));
  g.add(box(0.2, 0.38, 0.75, 0x4a5a6a, 0.72, 0.42, 0));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function pouf(x: number, z: number, color = 0xef4444): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.38, 0.48), mat(color, { roughness: 0.85 }));
  m.position.set(x, 0.19, z);
  m.castShadow = true;
  return m;
}

function roundTable(x: number, z: number, r = 0.75): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.055, 24), mat(0xc4a574, { roughness: 0.55 }));
  top.position.y = 0.74;
  top.castShadow = true;
  g.add(top);
  g.add(box(0.11, 0.72, 0.11, 0x8b6914, 0, 0.36, 0));
  g.position.set(x, 0, z);
  return g;
}

function whiteboard(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.2, 1.5, 0.08, 0xf1f5f9, 0, 1.05, 0));
  g.add(box(1.25, 0.08, 0.1, 0x94a3b8, 0, 0.3, 0));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function filingCabinet(x: number, z: number, color = 0x6b7c4a): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.75, 1.3, 0.48, color, 0, 0.65, 0));
  for (let i = 0; i < 3; i++) {
    g.add(box(0.58, 0.04, 0.02, 0x4a5635, 0, 0.38 + i * 0.3, 0.24));
  }
  g.position.set(x, 0, z);
  return g;
}

function woodCabinet(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.95, 1.05, 0.42, 0xa67c52, 0, 0.52, 0, { roughness: 0.7 }));
  g.add(box(0.02, 0.75, 0.02, 0x78716c, -0.22, 0.58, 0.22));
  g.add(box(0.02, 0.75, 0.02, 0x78716c, 0.22, 0.58, 0.22));
  g.position.set(x, 0, z);
  return g;
}

function addWindow(scene: THREE.Scene, x: number, y: number, z: number, w: number, h: number) {
  scene.add(box(w + 0.08, h + 0.08, 0.06, 0x4a4035, x, y, z));
  scene.add(box(w, h, 0.02, 0x6a8ab0, x, y, z + 0.02, { transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.3, emissive: 0x223344, emissiveIntensity: 0.3 }));
}

function buildModuleDecor(scene: THREE.Scene, mod: OfficeModule, dash: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } | undefined, sinks: { serverLights: THREE.Mesh[]; researchScreens: THREE.Mesh[]; animators: Array<(t: number) => void> }) {
  const c = moduleCenter(mod);
  const half = MODULE_SIZE * 0.35;
  const member = TEAM.find((t) => t.moduleId === mod.id);

  if (member) {
    if (mod.kind === "glass") {
      scene.add(glassPanel(MODULE_SIZE * 0.92, 1.7, 0.06, c.x, 1.0, c.z + half + 0.15));
      scene.add(glassPanel(0.06, 1.7, MODULE_SIZE * 0.7, c.x + half + 0.1, 1.0, c.z));
    }
    const wp = buildWorkplace(member.theme, c.x, c.z);
    scene.add(wp.root);
    sinks.serverLights.push(...wp.serverLights);
    sinks.researchScreens.push(...wp.screens);
    sinks.animators.push(...wp.animators);
    scene.add(plant(c.x + (mod.col % 2 === 0 ? 1.3 : -1.3), c.z - 1.1, 0.75));
    return;
  }

  if (mod.kind === "hq") {
    scene.add(deskWithMonitor(c.x - 0.5, c.z + 0.3, 0));
    scene.add(chair(c.x - 0.5, c.z + 0.95, Math.PI));
    if (dash) {
      const panel = box(2.3, 1.4, 0.08, 0x1e293b, 0, 1.45, 0);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.2), new THREE.MeshBasicMaterial({ map: dash.tex, toneMapped: false }));
      screen.position.set(0, 1.45, 0.05);
      const grp = new THREE.Group();
      grp.add(panel);
      grp.add(screen);
      grp.position.set(c.x + 0.3, 0, c.z - half - 0.05);
      scene.add(grp);
    }
    const rack = serverRack(c.x - 1.4, c.z - 0.9);
    scene.add(rack);
    for (const led of rack.children) {
      if ((led as THREE.Mesh).isMesh && (led as THREE.Mesh).position.z > 0.2) sinks.serverLights.push(led as THREE.Mesh);
    }
    scene.add(plant(c.x + 1.3, c.z + 1.05, 0.8));
  } else if (mod.kind === "meeting") {
    scene.add(roundTable(c.x, c.z, 0.8));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      scene.add(chair(c.x + Math.cos(a) * 1.1, c.z + Math.sin(a) * 1.1, a + Math.PI));
    }
    scene.add(whiteboard(c.x - 1.05, c.z - 1.5, 0));
    scene.add(woodCabinet(c.x + 1.2, c.z - 1.4));
    scene.add(plant(c.x + 1.55, c.z + 1.25, 0.85));
  } else if (mod.kind === "kitchen") {
    const kit = buildKitchen(c.x, c.z);
    scene.add(kit.root);
    sinks.animators.push(...kit.animators);
  } else if (mod.kind === "lounge") {
    if (mod.id === "lounge-l") {
      scene.add(sofa(c.x + 0.3, c.z + 0.2, 0.15));
      scene.add(pouf(c.x + 1.35, c.z + 0.95, 0xef4444));
      scene.add(pouf(c.x - 0.55, c.z + 1.05, 0xdc2626));
      scene.add(roundTable(c.x + 0.55, c.z + 1.2, 0.38));
      scene.add(plant(c.x - 1.25, c.z - 1.05, 0.95));
      scene.add(plant(c.x + MODULE_SIZE - 0.35, c.z - 0.95, 0.9));
    } else {
      scene.add(filingCabinet(c.x + 0.95, c.z - 0.85));
      scene.add(plant(c.x + 1.25, c.z + 1.05, 0.85));
    }
  } else if (mod.kind === "free") {
    scene.add(box(1.05, 0.04, 0.55, 0xe2e8f0, c.x, 0.72, c.z, { transparent: true, opacity: 0.55 }));
    scene.add(plant(c.x + 1.05, c.z - 0.95, 0.7));
  }
}

export interface OfficeHandles {
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  renderer: THREE.WebGLRenderer;
  researchScreens: THREE.Mesh[];
  serverLights: THREE.Mesh[];
  amenities: AmenitiesHandles;
  setUsageTexture: (pct: number | null) => void;
  setDaylight: (mode: DaylightMode) => void;
  setDashboard: (data: DashboardData) => void;
  refreshLabels: () => void;
  resize: () => void;
  render: () => void;
  dispose: () => void;
  tick: (dt: number, now: number) => void;
}

function addWallPlaque(scene: THREE.Scene, getLabel: () => string, opts: { x: number; y: number; z: number; w: number; h: number }) {
  const plate = box(opts.w + 0.08, opts.h + 0.08, 0.04, 0xd8dde4, opts.x, opts.y, opts.z - 0.01, { roughness: 0.55, metalness: 0.08 });
  scene.add(plate);
  const c = document.createElement("canvas");
  const vertical = opts.h > opts.w;
  c.width = vertical ? 256 : 512;
  c.height = vertical ? 512 : 256;
  const ctx = c.getContext("2d")!;
  const tex = new THREE.CanvasTexture(c);
  registerLabel(tex, () => {
    const label = getLabel();
    drawnLabels.set(tex, label);
    ctx.fillStyle = "#eef1f5";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "#3a4450";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (vertical) {
      ctx.font = "700 72px Segoe UI, system-ui, sans-serif";
      ctx.save();
      ctx.translate(c.width / 2, c.height / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    } else {
      ctx.font = "700 56px Segoe UI, system-ui, sans-serif";
      ctx.fillText(label, c.width / 2, c.height / 2);
    }
    tex.needsUpdate = true;
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(opts.w, opts.h), new THREE.MeshBasicMaterial({ map: tex }));
  mesh.position.set(opts.x, opts.y, opts.z);
  scene.add(mesh);
}

export function createOffice(canvas: HTMLCanvasElement): OfficeHandles {
  const scene = new THREE.Scene();
  const bounds = officeBounds();
  const width = bounds.maxX - bounds.minX;
  const depth = bounds.maxZ - bounds.minZ;
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;

  const camera = new THREE.OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0.1, 100);
  camera.position.set(centerX + 14, 16, centerZ + 14);
  camera.lookAt(centerX, 0.5, centerZ);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.screenSpacePanning = true;
  controls.minZoom = 0.6;
  controls.maxZoom = 2.5;
  controls.minPolarAngle = 0.4;
  controls.maxPolarAngle = 1.3;
  controls.target.set(centerX, 0.5, centerZ);

  const hemi = new THREE.HemisphereLight(0xfff0d0, 0xd4c4a8, 0.85);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe4b5, 1.15);
  sun.position.set(10, 18, 8);
  sun.castShadow = true;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff5e0, 0.35);
  fill.position.set(-8, 10, -6);
  scene.add(fill);
  scene.add(new THREE.AmbientLight(0xfff0d8, 0.32));

  const point1 = new THREE.PointLight(0xffcc88, 0.6, 8);
  point1.position.set(centerX - 3, 2.2, centerZ - 2);
  scene.add(point1);
  const point2 = new THREE.PointLight(0xffaa66, 0.45, 7);
  point2.position.set(centerX + 4, 2.0, centerZ + 3);
  scene.add(point2);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width + 1, depth + 1), new THREE.MeshStandardMaterial({ map: woodFloorTexture(), roughness: 0.75 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(centerX, 0, centerZ);
  floor.receiveShadow = true;
  scene.add(floor);

  const wallH = 2.6;
  const wallMat = mat(0x3a3530, { roughness: 0.9 });
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, wallH, 0.15), wallMat)).position.set(centerX, wallH / 2, bounds.minZ - 0.1);
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, wallH, depth + 0.4), wallMat)).position.set(bounds.minX - 0.1, wallH / 2, centerZ);

  addWindow(scene, centerX - 3.5, 1.6, bounds.minZ + 0.05, 1.8, 1.1);
  addWindow(scene, centerX + 2.5, 1.6, bounds.minZ + 0.05, 1.6, 1.0);
  addWindow(scene, bounds.minX + 0.05, 1.55, centerZ - 1.5, 1.4, 1.0);

  for (const mod of MODULES) {
    const c = moduleCenter(mod);
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(MODULE_SIZE * 0.92, MODULE_SIZE * 0.92), mat(mod.carpet, { roughness: 0.92 }));
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(c.x, 0.01, c.z);
    scene.add(carpet);
    const label = carpetLabel(() => mod.label, mod.kind === "free");
    label.position.set(c.x, 0.02, c.z + MODULE_SIZE * 0.28);
    scene.add(label);
  }

  const sinks = { serverLights: [] as THREE.Mesh[], researchScreens: [] as THREE.Mesh[], animators: [] as Array<(t: number) => void> };
  let dash: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } | undefined;

  for (const mod of MODULES) {
    buildModuleDecor(scene, mod, dash, sinks);
  }

  addWallPlaque(scene, () => "MY BOTS", { x: centerX, y: 1.9, z: bounds.minZ + 0.02, w: 2.4, h: 0.65 });

  const amenities = createAmenities(scene);

  function setDaylight(mode: DaylightMode) {
    const p = DAYLIGHT_PRESETS[mode];
    scene.background = new THREE.Color(p.background);
    hemi.color.set(p.hemiSky);
    hemi.groundColor.set(p.hemiGround);
    hemi.intensity = p.hemi;
    sun.color.set(p.sunColor);
    sun.intensity = p.sun;
    fill.intensity = p.fill;
    renderer.toneMappingExposure = p.exposure;
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const view = Math.max(width, depth) * 0.65;
    camera.left = -view * aspect;
    camera.right = view * aspect;
    camera.top = view;
    camera.bottom = -view;
    camera.updateProjectionMatrix();
  }

  function refreshLabels() {
    for (const repaint of labelRepainters) repaint();
  }

  setDaylight("day");
  resize();

  return {
    scene,
    camera,
    renderer,
    researchScreens: sinks.researchScreens,
    serverLights: sinks.serverLights,
    amenities,
    setUsageTexture: () => {},
    setDaylight,
    setDashboard: () => {},
    refreshLabels,
    resize,
    render: () => {
      controls.update();
      renderer.render(scene, camera);
    },
    dispose: () => {
      controls.dispose();
      renderer.dispose();
    },
    tick: (dt, now) => {
      for (const anim of sinks.animators) anim(now);
    },
  };
}

export function updateResearchScreens(screens: THREE.Mesh[], t: number) {
  for (const screen of screens) {
    const mat = screen.material as THREE.MeshStandardMaterial;
    if (mat.emissive) mat.emissiveIntensity = 0.3 + Math.sin(t * 2) * 0.15;
  }
}

export function blinkServers(lights: THREE.Mesh[], t: number) {
  for (const light of lights) {
    const mat = light.material as THREE.MeshStandardMaterial;
    if (mat.emissive) mat.emissiveIntensity = 0.4 + Math.sin(t * 3 + light.position.y) * 0.3;
  }
}
