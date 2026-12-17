/**
 * Büro-Raster & Team – Single Source of Truth
 * Display names customized for SotSot, Mama (Chief of Staff), PAPA, Presales
 */

export const MODULE_SIZE = 3.5;
export const GRID_COLS = 5;
export const GRID_ROWS = 3;

export type ModuleKind = "glass" | "desk" | "lounge" | "free" | "hq" | "meeting" | "kitchen" | "research";

export interface OfficeModule {
  id: string;
  label: string;
  col: number;
  row: number;
  kind: ModuleKind;
  carpet: number;
}

export const MODULES: OfficeModule[] = [
  { id: "lead", label: "LEITUNG", col: 0, row: 0, kind: "glass", carpet: 0xb8c2ce },
  { id: "atelier", label: "ATELIER", col: 1, row: 0, kind: "desk", carpet: 0xa8bc90 },
  { id: "hq", label: "HQ", col: 2, row: 0, kind: "hq", carpet: 0x8aa4c0 },
  { id: "network", label: "NETZWERK", col: 3, row: 0, kind: "desk", carpet: 0xb09878 },
  { id: "free-1", label: "UPDATES", col: 4, row: 0, kind: "desk", carpet: 0x7a9ab8 },
  { id: "free-2", label: "SEKRETARIAT", col: 0, row: 1, kind: "desk", carpet: 0xc4a8b0 },
  { id: "mail", label: "POSTSTELLE", col: 1, row: 1, kind: "desk", carpet: 0x8eabc4 },
  { id: "research", label: "RECHERCHE", col: 2, row: 1, kind: "research", carpet: 0x5a9a94 },
  { id: "home", label: "HAUSTECHNIK", col: 3, row: 1, kind: "desk", carpet: 0x8fba9a },
  { id: "kitchen", label: "KÜCHE", col: 4, row: 1, kind: "kitchen", carpet: 0xa890b8 },
  { id: "lounge-l", label: "LOUNGE", col: 0, row: 2, kind: "lounge", carpet: 0x6e9850 },
  { id: "lounge-r", label: "LOUNGE", col: 1, row: 2, kind: "lounge", carpet: 0x6e9850 },
  { id: "meeting", label: "BESPRECHUNG", col: 2, row: 2, kind: "meeting", carpet: 0xc2b090 },
  { id: "workshop", label: "WERKSTATT", col: 3, row: 2, kind: "desk", carpet: 0xb09060 },
  { id: "free-3", label: "ENTWICKLUNG", col: 4, row: 2, kind: "desk", carpet: 0x6a7e92 },
];

export function moduleCenter(mod: OfficeModule): { x: number; z: number } {
  const x0 = -((GRID_COLS - 1) * MODULE_SIZE) / 2;
  const z0 = -((GRID_ROWS - 1) * MODULE_SIZE) / 2;
  return { x: x0 + mod.col * MODULE_SIZE, z: z0 + mod.row * MODULE_SIZE };
}

export function getModule(id: string): OfficeModule {
  const m = MODULES.find((x) => x.id === id);
  if (!m) throw new Error(`Unknown module ${id}`);
  return m;
}

export function officeBounds() {
  const half = MODULE_SIZE / 2;
  const pad = 0.45;
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const m of MODULES) {
    const c = moduleCenter(m);
    minX = Math.min(minX, c.x - half); maxX = Math.max(maxX, c.x + half);
    minZ = Math.min(minZ, c.z - half); maxZ = Math.max(maxZ, c.z + half);
  }
  return { minX: minX - pad, maxX: maxX + pad, minZ: minZ - pad, maxZ: maxZ + pad };
}

export type BotId = "Jarvis" | "Postfach" | "Recherche" | "SmartHome" | "Netzwerk" | "Bilder" | "3D Druck" | "Update" | "Sekretärin" | "Entwicklung";

export type Accessory = "headset" | "envelope" | "magnifier" | "bulb" | "router" | "palette" | "caliper" | "refresh" | "folder" | "code";
export type WorkplaceTheme = "lead" | "mail" | "research" | "home" | "network" | "atelier" | "workshop" | "updates" | "secretariat" | "dev";

export interface TeamMember {
  id: BotId;
  label: string;
  agentUuid: string;
  color: number;
  department: string;
  accessory: Accessory;
  theme: WorkplaceTheme;
  moduleId: string;
  loungeModuleId: "lounge-l" | "lounge-r";
  loungeOffset: { x: number; z: number };
}

export const AGENT_ALIASES: Record<string, BotId> = {
  jarvis: "Jarvis", sotsot: "Jarvis",
  postfach: "Postfach",
  recherche: "Recherche", research: "Recherche",
  smarthome: "SmartHome",
  netzwerk: "Netzwerk",
  bilder: "Bilder",
  "3d druck": "3D Druck",
  update: "Update", presales: "Update",
  sekretärin: "Sekretärin", mama: "Sekretärin",
  entwicklung: "Entwicklung", papa: "Entwicklung",
};

export const TEAM: TeamMember[] = [
  { id: "Jarvis", label: "SotSot", agentUuid: "00000000-0000-4000-8000-000000000001", color: 0x3b82f6, department: "Operations", theme: "lead", accessory: "headset", moduleId: "atelier", loungeModuleId: "lounge-l", loungeOffset: { x: -0.85, z: 0.4 } },
  { id: "Sekretärin", label: "Mama", agentUuid: "00000000-0000-4000-8000-000000000009", color: 0xec4899, department: "Chief of Staff", theme: "secretariat", accessory: "folder", moduleId: "lead", loungeModuleId: "lounge-l", loungeOffset: { x: 0.65, z: 0.45 } },
  { id: "Entwicklung", label: "PAPA", agentUuid: "00000000-0000-4000-8000-000000000010", color: 0x10b981, department: "Events & Sales", theme: "dev", accessory: "code", moduleId: "hq", loungeModuleId: "lounge-r", loungeOffset: { x: -0.7, z: 0.5 } },
  { id: "Update", label: "Presales", agentUuid: "00000000-0000-4000-8000-000000000008", color: 0xf59e0b, department: "Reporting", theme: "updates", accessory: "refresh", moduleId: "free-1", loungeModuleId: "lounge-r", loungeOffset: { x: 0.85, z: -0.55 } },
];

export const KNOWN_AGENTS: readonly string[] = TEAM.map((t) => t.id);

export function findMember(name: string): TeamMember | undefined {
  const key = name.trim().toLowerCase();
  const aliased = AGENT_ALIASES[key];
  if (aliased) return TEAM.find((t) => t.id === aliased);
  return TEAM.find((t) => t.id.toLowerCase() === key || t.label.toLowerCase() === key);
}

export function normalizeAgentName(name: string): string {
  return findMember(name)?.id ?? name.trim();
}

export function deskPosition(member: TeamMember) { return moduleCenter(getModule(member.moduleId)); }
export function loungePosition(member: TeamMember) {
  const c = moduleCenter(getModule(member.loungeModuleId));
  return { x: c.x + member.loungeOffset.x, z: c.z + member.loungeOffset.z };
}
