import { BikeType } from './types';

export type GhostSample = [timeSec: number, totalS: number, lat: number, hopY: number];

export interface GhostRecording {
  finishTime: number;
  bikeType: BikeType;
  samples: GhostSample[];
}

const MAX_SAMPLES = 2000;
const SAMPLE_INTERVAL_SEC = 0.25;

export class GhostRecorder {
  private samples: GhostSample[] = [];
  private lastSampleTime = -1;

  reset(): void {
    this.samples = [];
    this.lastSampleTime = -1;
  }

  record(timeSec: number, totalS: number, lat: number, hopY: number): void {
    if (this.samples.length >= MAX_SAMPLES) return;
    if (this.lastSampleTime >= 0 && timeSec - this.lastSampleTime < SAMPLE_INTERVAL_SEC) return;
    this.lastSampleTime = timeSec;
    this.samples.push([
      Math.round(timeSec * 100) / 100,
      Math.round(totalS * 100) / 100,
      Math.round(lat * 100) / 100,
      Math.round(hopY * 100) / 100,
    ]);
  }

  saveIfBest(storageKey: string, finishTime: number, bikeType: BikeType): boolean {
    if (this.samples.length < 4 || !Number.isFinite(finishTime) || finishTime <= 0) return false;
    try {
      const existingRaw = localStorage.getItem(storageKey);
      if (existingRaw) {
        const existing = JSON.parse(existingRaw) as Partial<GhostRecording>;
        if (typeof existing.finishTime === 'number' && existing.finishTime <= finishTime) {
          return false;
        }
      }
      const payload: GhostRecording = {
        finishTime,
        bikeType,
        samples: this.samples,
      };
      localStorage.setItem(storageKey, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
}

export class GhostReplayer {
  private recording: GhostRecording | null = null;
  private cursor = 0;

  load(storageKey: string): boolean {
    this.cursor = 0;
    this.recording = null;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return false;
      const parsed = JSON.parse(raw) as Partial<GhostRecording>;
      if (
        typeof parsed.finishTime === 'number' &&
        Array.isArray(parsed.samples) &&
        parsed.samples.length >= 2 &&
        parsed.bikeType
      ) {
        this.recording = parsed as GhostRecording;
        return true;
      }
    } catch {
      // ignore storage errors
    }
    return false;
  }

  hasGhost(): boolean {
    return this.recording !== null && this.recording.samples.length >= 2;
  }

  getBikeType(): BikeType {
    return this.recording?.bikeType ?? 'roadbike';
  }

  getFinishTime(): number | null {
    return this.recording?.finishTime ?? null;
  }

  sample(timeSec: number): { totalS: number; lat: number; hopY: number; active: boolean } {
    if (!this.recording || this.recording.samples.length < 2) {
      return { totalS: 0, lat: 0, hopY: 0, active: false };
    }
    const s = this.recording.samples;
    if (timeSec <= s[0][0]) {
      return { totalS: s[0][1], lat: s[0][2], hopY: s[0][3], active: true };
    }
    const last = s[s.length - 1];
    if (timeSec >= last[0]) {
      return { totalS: last[1], lat: last[2], hopY: last[3], active: false };
    }

    if (this.cursor >= s.length - 1 || s[this.cursor][0] > timeSec) {
      this.cursor = 0;
    }
    while (this.cursor < s.length - 2 && s[this.cursor + 1][0] < timeSec) {
      this.cursor++;
    }

    const a = s[this.cursor];
    const b = s[this.cursor + 1];
    const span = Math.max(0.001, b[0] - a[0]);
    const u = Math.max(0, Math.min(1, (timeSec - a[0]) / span));
    return {
      totalS: a[1] + (b[1] - a[1]) * u,
      lat: a[2] + (b[2] - a[2]) * u,
      hopY: a[3] + (b[3] - a[3]) * u,
      active: true,
    };
  }
}
