export type DaylightMode = "day" | "night";

export interface DaylightPreset {
  background: number;
  hemiSky: number;
  hemiGround: number;
  hemi: number;
  sun: number;
  sunColor: number;
  fill: number;
  ambient: number;
  exposure: number;
}

export const DAYLIGHT_PRESETS: Record<DaylightMode, DaylightPreset> = {
  day: {
    background: 0x1a1510,
    hemiSky: 0xfff0d0,
    hemiGround: 0xd4c4a8,
    hemi: 0.9,
    sun: 1.2,
    sunColor: 0xffe4b5,
    fill: 0.4,
    ambient: 0.35,
    exposure: 1.2,
  },
  night: {
    background: 0x0a0810,
    hemiSky: 0x4a3a6a,
    hemiGround: 0x2a2018,
    hemi: 0.6,
    sun: 0.4,
    sunColor: 0xffb86a,
    fill: 0.3,
    ambient: 0.4,
    exposure: 1.05,
  },
};

export const DAYLIGHT_STORAGE_KEY = "bot-office-daylight";

export function isDaylightMode(value: unknown): value is DaylightMode {
  return value === "day" || value === "night";
}

export function resolveDaylight(saved: string | null | undefined, hour: number): DaylightMode {
  if (isDaylightMode(saved)) return saved;
  return hour >= 19 || hour < 7 ? "night" : "day";
}

export function toggleDaylight(mode: DaylightMode): DaylightMode {
  return mode === "day" ? "night" : "day";
}
