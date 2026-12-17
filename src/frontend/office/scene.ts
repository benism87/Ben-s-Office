import * as THREE from "three";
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

function box(
  w: number,
  h: number,
  d: number,
  color: number,
  x: number,
  y: number,
  z: number,
  opts: Partial<THREE.MeshStandardMaterialParameters> = {},
) {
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
    ctx.strokeStyle = "rgba(110,70,35,0.25)";
    ctx.beginPath();
    ctx.moveTo(0, y + 34);
    ctx.lineTo(512, y + 34);
    ctx.stroke();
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
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14 * scale, 0.18 * scale, 0.2 * scale, 12),
    mat(0xb8956a, { roughness: 0.7 }),
  );
  pot.position.y = 0.1 * scale;
  pot.castShadow = true;
  g.add(pot);
  const crown = new THREE.Mesh(
    new THREE.SphereGeometry(0.28 * scale, 16, 12),
    mat(0x4a7c3f, { roughness: 0.75 }),
  );
  crown.position.y = 0.42 * scale;
  crown.scale.set(1.1, 1.0, 1.1);
  crown.castShadow = true;
  g.add(crown);
  g.position.set(x, 0, z);
  return g;
}

function chair(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.38, 0.05, 0.38, 0x2a2a2a, 0, 0.42, 0));
  g.add(box(0.38, 0.42, 0.05, 0x1a1a1a, 0, 0.65, -0.16));
  for (const [lx, lz] of [
    [-0.13, -0.13],
    [0.13, -0.13],
    [-0.13, 0.13],
    [0.13, 0.13],
  ] as [number, number][]) {
    g.add(box(0.035, 0.4, 0.035, 0x3a3a3a, lx, 0.2, lz));
  }
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function deskWithMonitor(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.25, 0.05, 0.62, 0xc4a574, 0, 0.72, 0, { roughness: 0.65 }));
  for (const [lx, lz] of [
    [-0.52, -0.24],
    [0.52, -0.24],
    [-0.52, 0.24],
    [0.52, 0.24],
  ] as [number, number][]) {
    g.add(box(0.05, 0.72, 0.05, 0x8b6914, lx, 0.36, lz));
  }
  g.add(box(0.52, 0.36, 0.04, 0x1e293b, 0, 1.05, -0.22));
  g.add(
    box(0.44, 0.28, 0.02, 0x0f172a, 0, 1.05, -0.19, {
      emissive: 0x1a2332,
      emissiveIntensity: 0.45,
    }),
  );
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function serverRack(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.55, 1.55, 0.45, 0x1e293b, 0, 0.78, 0));
  for (let i = 0; i < 6; i++) {
    g.add(
      box(0.48, 0.06, 0.02, 0x22c55e, 0, 0.35 + i * 0.2, 0.23, {
        emissive: 0x16a34a,
        emissiveIntensity: 0.55,
      }),
    );
  }
  g.position.set(x, 0, z);
  return g;
}

function glassPanel(w: number, h: number, d: number, x: number, y: number, z: number): THREE.Mesh {
  return box(w, h, d, 0xb8d4ea, x, y, z, {
    transparent: true,
    opacity: 0.32,
    roughness: 0.12,
    metalness: 0.12,
    depthWrite: false,
  });
}

function sofa(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.5, 0.35, 0.7, 0x5a6a7a, 0, 0.28, 0));
  g.add(box(1.5, 0.45, 0.18, 0x4a5a6a, 0, 0.55, -0.26));
  g.add(box(0.18, 0.35, 0.7, 0x4a5a6a, -0.66, 0.4, 0));
  g.add(box(0.18, 0.35, 0.7, 0x4a5a6a, 0.66, 0.4, 0));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function pouf(x: number, z: number, color = 0xef4444): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.45), mat(color, { roughness: 0.85 }));
  m.position.set(x, 0.18, z);
  m.castShadow = true;
  return m;
}

function roundTable(x: number, z: number, r = 0.7): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.05, 24), mat(0xc4a574, { roughness: 0.55 }));
  top.position.y = 0.72;
  top.castShadow = true;
  g.add(top);
  g.add(box(0.1, 0.7, 0.1, 0x8b6914, 0, 0.35, 0));
  g.position.set(x, 0, z);
  return g;
}

function whiteboard(x: number, z: number, rotY = 0): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.1, 1.4, 0.08, 0xf1f5f9, 0, 1.0, 0));
  g.add(box(1.15, 0.08, 0.1, 0x94a3b8, 0, 0.28, 0));
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

function filingCabinet(x: number, z: number, color = 0x6b7c4a): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.7, 1.2, 0.45, color, 0, 0.6, 0));
  for (let i = 0; i < 3; i++) {
    g.add(box(0.55, 0.04, 0.02, 0x4a5635, 0, 0.35 + i * 0.28, 0.23));
  }
  g.position.set(x, 0, z);
  return g;
}

function woodCabinet(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.9, 1.0, 0.4, 0xa67c52, 0, 0.5, 0, { roughness: 0.7 }));
  g.add(box(0.02, 0.7, 0.02, 0x78716c, -0.2, 0.55, 0.21));
  g.add(box(0.02, 0.7, 0.02, 0x78716c, 0.2, 0.55, 0.21));
  g.position.set(x, 0, z);
  return g;
}

function buildModuleDecor(
  scene: THREE.Scene,
  mod: OfficeModule,
  dash: { canvas: HTMLCanvasElement; tex: THREE.CanvasTexture } | undefined,
  sinks: {
    serverLights: THREE.Mesh[];
    researchScreens: THREE.Mesh[];
    animators: Array<(t: number) => void>;
  },
) {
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
    scene.add(plant(c.x + (mod.col % 2 === 0 ? 1.2 : -1.2), c.z - 1.05, 0.7));
    return;
  }

  if (mod.kind === "hq") {
    scene.add(deskWithMonitor(c.x - 0.5, c.z + 0.3, 0));
    scene.add(chair(c.x - 0.5, c.z + 0.9, Math.PI));
    if (dash) {
      const panel = box(2.2, 1.3, 0.08, 0x1e293b, 0, 1.4, 0);
      const screen = new THREE.Mesh(
        new THREE.PlaneGeometry(2.0, 1.15),
        new THREE.MeshBasicMaterial({ map: dash.tex, toneMapped: false }),
      );
      screen.position.set(0, 1.4, 0.05);
      const grp = new THREE.Group();
      grp.add(panel);
      grp.add(screen);
      grp.position.set(c.x + 0.3, 0, c.z - half - 0.05);
      scene.add(grp);
    }
    const rack = serverRack(c.x - 1.35, c.z - 0.85);
    scene.add(rack);
    for (const led of rack.children) {
      if ((led as THREE.Mesh).isMesh && (led as THREE.Mesh).position.z > 0.2)
        sinks.serverLights.push(led as THREE.Mesh);
    }
    scene.add(plant(c.x + 1.2, c.z + 1.0, 0.75));
  } else if (mod.kind === "meeting") {
    scene.add(roundTable(c.x, c.z, 0.75));
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      scene.add(chair(c.x + Math.cos(a) * 1.05, c.z + Math.sin(a) * 1.05, a + Math.PI));
    }
    scene.add(whiteboard(c.x - 1.0, c.z - 1.45, 0));
    scene.add(woodCabinet(c.x + 1.15, c.z - 1.35));
    scene.add(plant(c.x + 1.5, c.z + 1.2, 0.8));
  } else if (mod.kind === "kitchen") {
    const kit = buildKitchen(c.x, c.z);
    scene.add(kit.root);
    sinks.animators.push(...kit.animators);
  } else if (mod.kind === "lounge") {
    if (mod.id === "lounge-l") {
      scene.add(sofa(c.x + 0.3, c.z + 0.2, 0.15));
      scene.add(pouf(c.x + 1.3, c.z + 0.9, 0xef4444));
      scene.add(pouf(c.x - 0.5, c.z + 1.0, 0xdc2626));
      scene.add(roundTable(c.x + 0.5, c.z + 1.15, 0.35));
      scene.add(plant(c.x - 1.2, c.z - 1.0, 0.9));
      scene.add(plant(c.x + MODULE_SIZE - 0.3, c.z - 0.9, 0.85));
    } else {
      scene.add(filingCabinet(c.x + 0.9, c.z - 0.8));
      scene.add(plant(c.x + 1.2, c.z + 1.0, 0.8));
    }
  } else if (mod.kind === "free") {
    scene.add(box(1.0, 0.04, 0.5, 0xe2e8f0, c.x, 0.7, c.z, { transparent: true, opacity: 0.55 }));
    scene.add(plant(c.x + 1.0, c.z - 0.9, 0.65));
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

function addWallPlaque(
  scene: THREE.Scene,
  getLabel: () => string,
  opts: { x: number; y: number; z: number; w: number; h: number },
) {
  const plate = box(opts.w + 0.08, opts.h + 0.08, 0.04, 0xd8dde4, opts.x, opts.y, opts.z - 0.01, {
    roughness: 0.55,
    metalness: 0.08,
  });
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
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(opts.w, opts.h),
    new THREE.MeshBasicMaterial({ map: tex }),
  );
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
  camera.position.set(centerX + 12, 14, centerZ + 12);
  camera.lookAt(centerX, 0, centerZ);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const hemi = new THREE.HemisphereLight(0xfff0d0, 0xd4c4a8, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe4b5, 1.2);
  sun.position.set(8, 16, 6);
  sun.castShadow = true;
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xfff5e0, 0.4);
  fill.position.set(-6, 8, -4);
  scene.add(fill);
  scene.add(new THREE.AmbientLight(0xfff0d8, 0.35));

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width + 1, depth + 1),
    new THREE.MeshStandardMaterial({ map: woodFloorTexture(), roughness: 0.75 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(centerX, 0, centerZ);
  floor.receiveShadow = true;
  scene.add(floor);

  const wallH = 2.4;
  const wallMat = mat(0x3a3530, { roughness: 0.9 });
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, wallH, 0.15), wallMat)).position.set(centerX, wallH / 2, bounds.minZ - 0.1);
  scene.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, wallH, depth + 0.4), wallMat)).position.set(bounds.minX - 0.1, wallH / 2, centerZ);

  for (const mod of MODULES) {
    const c = moduleCenter(mod);
    const carpet = new THREE.Mesh(
      new THREE.PlaneGeometry(MODULE_SIZE * 0.92, MODULE_SIZE * 0.92),
      mat(mod.carpet, { roughness: 0.92 }),
    );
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

  addWallPlaque(scene, () => "MY BOTS", { x: centerX, y: 1.8, z: bounds.minZ + 0.02, w: 2.2, h: 0.6 });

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
    const view = Math.max(width, depth) * 0.62;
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
    render: () => renderer.render(scene, camera),
    dispose: () => renderer.dispose(),
    tick: (dt, now) => {
      for (const anim of sinks.animators) anim(now);
    },
  };
}
