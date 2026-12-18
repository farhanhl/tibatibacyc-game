import { BellStyleId, BikeLiveryId } from './types';

const PROGRESSION_KEY = 'tibatiba_progress_v1';

export interface LiverySpec {
  id: BikeLiveryId;
  cost: number;
  frameHex: number | null;
  accentHex: number | null;
  swatchCss: string;
}

export interface BellStyleSpec {
  id: BellStyleId;
  cost: number;
}

export const LIVERY_CATALOG: readonly LiverySpec[] = [
  { id: 'default', cost: 0, frameHex: null, accentHex: null, swatchCss: '#64748b' },
  { id: 'merah_putih', cost: 120, frameHex: 0xdc2626, accentHex: 0xf8fafc, swatchCss: '#dc2626' },
  { id: 'stealth_carbon', cost: 180, frameHex: 0x181b22, accentHex: 0xef4444, swatchCss: '#181b22' },
  { id: 'bekasi_gold', cost: 250, frameHex: 0xeab308, accentHex: 0x1e293b, swatchCss: '#eab308' },
  { id: 'neon_mint', cost: 300, frameHex: 0x10b981, accentHex: 0x0f172a, swatchCss: '#10b981' },
  { id: 'sunset_coral', cost: 400, frameHex: 0xf97316, accentHex: 0xfef08a, swatchCss: '#f97316' },
];

export const BELL_CATALOG: readonly BellStyleSpec[] = [
  { id: 'classic', cost: 0 },
  { id: 'double_ding', cost: 150 },
  { id: 'mini_telolet', cost: 320 },
];

export interface ProgressionData {
  coins: number;
  unlockedLiveries: BikeLiveryId[];
  selectedLivery: BikeLiveryId;
  unlockedBells: BellStyleId[];
  selectedBell: BellStyleId;
}

function defaultProgression(): ProgressionData {
  return {
    coins: 0,
    unlockedLiveries: ['default'],
    selectedLivery: 'default',
    unlockedBells: ['classic'],
    selectedBell: 'classic',
  };
}

let cached: ProgressionData | null = null;

export function loadProgression(): ProgressionData {
  if (cached) return cached;
  try {
    const raw = localStorage.getItem(PROGRESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProgressionData>;
      const def = defaultProgression();
      const unlockedLiveries = Array.isArray(parsed.unlockedLiveries) && parsed.unlockedLiveries.length > 0
        ? Array.from(new Set<BikeLiveryId>(['default', ...parsed.unlockedLiveries]))
        : def.unlockedLiveries;
      const unlockedBells = Array.isArray(parsed.unlockedBells) && parsed.unlockedBells.length > 0
        ? Array.from(new Set<BellStyleId>(['classic', ...parsed.unlockedBells]))
        : def.unlockedBells;
      cached = {
        coins: typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) ? Math.max(0, Math.floor(parsed.coins)) : 0,
        unlockedLiveries,
        selectedLivery: parsed.selectedLivery && unlockedLiveries.includes(parsed.selectedLivery) ? parsed.selectedLivery : 'default',
        unlockedBells,
        selectedBell: parsed.selectedBell && unlockedBells.includes(parsed.selectedBell) ? parsed.selectedBell : 'classic',
      };
      return cached;
    }
  } catch {
    // ignore storage errors
  }
  cached = defaultProgression();
  return cached;
}

export function saveProgression(): void {
  const data = loadProgression();
  try {
    localStorage.setItem(PROGRESSION_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

export function getGowesCoins(): number {
  return loadProgression().coins;
}

export function addGowesCoins(amount: number): number {
  const data = loadProgression();
  data.coins = Math.max(0, Math.round(data.coins + amount));
  saveProgression();
  return data.coins;
}

export function getSelectedLivery(): BikeLiveryId {
  return loadProgression().selectedLivery;
}

export function getSelectedBell(): BellStyleId {
  return loadProgression().selectedBell;
}

export function getLiveryTint(id: BikeLiveryId): { frameHex: number; accentHex: number } | null {
  const spec = LIVERY_CATALOG.find((l) => l.id === id);
  if (!spec || spec.frameHex === null || spec.accentHex === null) return null;
  return { frameHex: spec.frameHex, accentHex: spec.accentHex };
}

export function isLiveryUnlocked(id: BikeLiveryId): boolean {
  return loadProgression().unlockedLiveries.includes(id);
}

export function isBellUnlocked(id: BellStyleId): boolean {
  return loadProgression().unlockedBells.includes(id);
}

export function unlockOrSelectLivery(id: BikeLiveryId): { ok: boolean; purchased: boolean; cost: number } {
  const data = loadProgression();
  const spec = LIVERY_CATALOG.find((l) => l.id === id);
  if (!spec) return { ok: false, purchased: false, cost: 0 };

  if (data.unlockedLiveries.includes(id)) {
    data.selectedLivery = id;
    saveProgression();
    return { ok: true, purchased: false, cost: 0 };
  }

  if (data.coins < spec.cost) {
    return { ok: false, purchased: false, cost: spec.cost };
  }

  data.coins -= spec.cost;
  data.unlockedLiveries.push(id);
  data.selectedLivery = id;
  saveProgression();
  return { ok: true, purchased: true, cost: spec.cost };
}

export function unlockOrSelectBell(id: BellStyleId): { ok: boolean; purchased: boolean; cost: number } {
  const data = loadProgression();
  const spec = BELL_CATALOG.find((b) => b.id === id);
  if (!spec) return { ok: false, purchased: false, cost: 0 };

  if (data.unlockedBells.includes(id)) {
    data.selectedBell = id;
    saveProgression();
    return { ok: true, purchased: false, cost: 0 };
  }

  if (data.coins < spec.cost) {
    return { ok: false, purchased: false, cost: spec.cost };
  }

  data.coins -= spec.cost;
  data.unlockedBells.push(id);
  data.selectedBell = id;
  saveProgression();
  return { ok: true, purchased: true, cost: spec.cost };
}
