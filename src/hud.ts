import * as THREE from 'three';
import { TOTAL_LAPS } from './race';
import { CityTrack } from './track';
import { BikeType, DistrictInfo, RacerState, RaceStats, TrackSample, WeatherMode } from './types';

function el<T extends HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec * 100) % 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function ordinal(n: number): string {
  if (n === 1) return '1ST';
  if (n === 2) return '2ND';
  if (n === 3) return '3RD';
  return `${n}TH`;
}

export class HudController {
  private readonly loadingEl = el('loading');
  private readonly titleEl = el('title');
  private readonly garageEl = el('garage');
  private readonly bikeDescEl = el('bike-desc');
  private readonly statSpeedEl = el('stat-speed');
  private readonly statAccelEl = el('stat-accel');
  private readonly statHopEl = el('stat-hop');
  private readonly statAgileEl = el('stat-agile');
  private readonly countdownEl = el('countdown');
  private readonly hudEl = el('hud');
  private readonly districtEl = el('district-label');
  private readonly lapEl = el('lap-label');
  private readonly posRankEl = el('pos-rank');
  private readonly progressFillEl = el('progress-fill');
  private readonly toastEl = el('toast');
  private readonly speedEl = el('speed');
  private readonly cadenceEl = el('cadence');
  private readonly staminaFillEl = el('stamina-fill');
  private readonly timerEl = el('timer');
  private readonly gapEl = el('gap');
  private readonly helpEl = el('help');
  private readonly soundWavesEl = el('sound-waves');
  private readonly soundOffEl = el('sound-off');
  private readonly weatherSunEl = el('weather-sun');
  private readonly weatherRainEl = el('weather-rain');
  private readonly minimapPathEl = el('minimap-path');
  private readonly minimapShortcutsEl = el('minimap-shortcuts');
  private readonly minimapRidersEl = el('minimap-riders');
  private readonly modalEl = el('modal');
  private readonly modalHeadingEl = el('modal-heading');
  private readonly modalSubEl = el('modal-sub');
  private readonly stravaCardEl = el('strava-card');
  private readonly leaderboardEl = el('leaderboard');
  private readonly flashFxEl = el('flash-fx');
  private readonly btnResumeEl = el<HTMLButtonElement>('btn-resume');

  private readonly riderDots: SVGCircleElement[] = [];
  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  private toastTimer = 0;
  private helpFadeTimer = 0;
  private lastRank = '';
  private lastLap = '';
  private lastDistrict = '';

  initMinimap(track: CityTrack, racers: RacerState[]): void {
    const pts = track.minimapPoints.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
    this.minimapPathEl.setAttribute('points', pts);

    this.minimapShortcutsEl.innerHTML = '';
    for (const sc of track.shortcuts) {
      const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      poly.setAttribute(
        'points',
        sc.minimapPoints.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ')
      );
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', '#facc15');
      poly.setAttribute('stroke-width', '2.0');
      poly.setAttribute('stroke-dasharray', '2.5 2');
      poly.setAttribute('stroke-linecap', 'round');
      this.minimapShortcutsEl.appendChild(poly);
    }

    this.minimapRidersEl.innerHTML = '';
    this.riderDots.length = 0;
    for (const r of racers) {
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', r.isPlayer ? '4.4' : '2.7');
      dot.setAttribute('fill', r.isPlayer ? '#e04d45' : r.jerseyColor);
      if (r.isPlayer) {
        dot.setAttribute('stroke', '#ffffff');
        dot.setAttribute('stroke-width', '1.4');
      }
      this.minimapRidersEl.appendChild(dot);
      this.riderDots.push(dot);
    }
  }

  hideLoading(): void {
    this.loadingEl.hidden = true;
  }

  showLoadingError(msg: string): void {
    this.loadingEl.hidden = false;
    this.loadingEl.textContent = msg;
  }

  enterGarage(): void {
    this.titleEl.hidden = true;
    this.garageEl.hidden = false;
    this.hudEl.hidden = true;
    this.modalEl.hidden = true;
  }

  leaveGarageToTitle(): void {
    this.garageEl.hidden = true;
    this.titleEl.hidden = false;
  }

  updateGarageStats(bikeType: BikeType): void {
    const specs: Record<
      BikeType,
      { desc: string; speed: number; accel: number; hop: number; agile: number }
    > = {
      roadbike: {
        desc: 'Ringan & aerodinamis. Top speed tertinggi di trek lurus Jl. Ahmad Yani & turunan Flyover.',
        speed: 96,
        accel: 78,
        hop: 72,
        agile: 75,
      },
      fixie: {
        desc: 'Fixed-gear responsif dengan velg deep-dish. Tahan Rem (S) + Belok (A/D) untuk SKID!',
        speed: 86,
        accel: 95,
        hop: 76,
        agile: 88,
      },
      seli: {
        desc: 'Roda 20" lipat super lincah di Jalan Tikus dengan lompatan Bunnyhop paling tinggi!',
        speed: 80,
        accel: 88,
        hop: 98,
        agile: 98,
      },
    };
    const s = specs[bikeType];
    this.bikeDescEl.textContent = s.desc;
    this.statSpeedEl.style.width = `${s.speed}%`;
    this.statAccelEl.style.width = `${s.accel}%`;
    this.statHopEl.style.width = `${s.hop}%`;
    this.statAgileEl.style.width = `${s.agile}%`;
  }

  enterCountdown(): void {
    this.titleEl.hidden = true;
    this.garageEl.hidden = true;
    this.hudEl.hidden = false;
    this.modalEl.hidden = true;
    this.countdownEl.hidden = false;
    this.helpEl.classList.remove('fade');
    this.helpFadeTimer = 8.0;
  }

  setCountdownText(text: string | null): void {
    if (text === null) {
      this.countdownEl.hidden = true;
    } else {
      this.countdownEl.hidden = false;
      this.countdownEl.textContent = text;
    }
  }

  triggerCameraFlash(): void {
    this.flashFxEl.classList.add('flash');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.flashFxEl.classList.remove('flash');
      });
    });
  }

  showPauseModal(player: RacerState, raceTime: number): void {
    this.modalHeadingEl.textContent = 'Balap Dijeda';
    this.modalSubEl.textContent = `${ordinal(player.rank)} / 8  ·  ${formatTime(raceTime)}`;
    this.stravaCardEl.hidden = true;
    this.leaderboardEl.hidden = true;
    this.btnResumeEl.hidden = false;
    this.btnResumeEl.textContent = 'Lanjutkan';
    this.modalEl.hidden = false;
  }

  private getFunnyTitle(rank: number, stats: RaceStats): string {
    if (stats.photosTaken >= 2) return '📸 Artis Fotoyu CFD';
    if (stats.shortcutsUsed >= 2) return '🛵 Jagoan Jalan Tikus';
    if (stats.wheelieSeconds >= 2.5) return '🔥 Raja Wheelie Bekasi';
    if (stats.bunnyhops >= 5) return '🐇 Kelinci Polisi Tidur';
    if (stats.nearMisses >= 4) return '⚡ Raja Selap-Selip';
    if (rank === 1) return '🏆 Juara Morning Crit';
    if (rank <= 3) return '☕ Sobat Kopi Tuku';
    return '🚴 Peleton Pagi 06:45';
  }

  showFinishModal(racers: RacerState[], player: RacerState, stats: RaceStats): void {
    this.modalHeadingEl.textContent =
      player.rank <= 3
        ? `Podium — Juara ${player.rank}!`
        : `Finish Posisi ${player.rank}`;
    this.modalSubEl.textContent = `WAKTU FINISH  ${formatTime(player.finishTime)}`;
    this.btnResumeEl.hidden = true;

    const bikeLabel =
      stats.bikeType === 'roadbike' ? 'ROADBIKE' : stats.bikeType === 'fixie' ? 'FIXIE' : 'SELI';
    const titleBadge = this.getFunnyTitle(player.rank, stats);
    this.stravaCardEl.innerHTML = `
      <div class="strava-head">
        <span>TIBA-TIBA MORNING CRIT · ${bikeLabel}</span>
        <span class="strava-badge">${titleBadge}</span>
      </div>
      <div class="strava-grid">
        <div class="strava-stat"><small>JARAK</small><strong>${stats.distanceKm.toFixed(2)} km</strong></div>
        <div class="strava-stat"><small>AVG SPEED</small><strong>${stats.avgSpeedKmh.toFixed(1)} km/h</strong></div>
        <div class="strava-stat"><small>MAX SPEED</small><strong>${stats.maxSpeedKmh.toFixed(1)} km/h</strong></div>
        <div class="strava-stat"><small>BUNNYHOP</small><strong>${stats.bunnyhops}×</strong></div>
        <div class="strava-stat"><small>NEAR MISS</small><strong>${stats.nearMisses}×</strong></div>
        <div class="strava-stat"><small>FOTO CFD</small><strong>${stats.photosTaken}×</strong></div>
      </div>`;
    this.stravaCardEl.hidden = false;

    const sorted = [...racers].sort((a, b) => a.rank - b.rank);
    const leaderDist = sorted[0].totalS;
    this.leaderboardEl.innerHTML = sorted
      .map((r) => {
        const timeStr = r.finished
          ? formatTime(r.finishTime)
          : `+${((leaderDist - r.totalS) / 14).toFixed(1)}s`;
        return `<div class="lb-row ${r.isPlayer ? 'player' : ''}">
          <div class="lb-left">
            <strong>${ordinal(r.rank)}</strong>
            <span class="lb-dot" style="background:${r.jerseyColor}"></span>
            <span>${r.name}</span>
          </div>
          <span>${timeStr}</span>
        </div>`;
      })
      .join('');
    this.leaderboardEl.hidden = false;
    this.modalEl.hidden = false;
  }

  hideModal(): void {
    this.modalEl.hidden = true;
  }

  setMuted(muted: boolean): void {
    this.soundWavesEl.toggleAttribute('hidden', muted);
    this.soundOffEl.toggleAttribute('hidden', !muted);
  }

  setWeather(mode: WeatherMode): void {
    const isRain = mode === 'gerimis';
    this.weatherSunEl.toggleAttribute('hidden', isRain);
    this.weatherRainEl.toggleAttribute('hidden', !isRain);
  }

  showToast(msg: string, duration = 2.0): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('visible');
    this.toastTimer = duration;
  }

  update(
    racers: RacerState[],
    player: RacerState,
    track: CityTrack,
    district: DistrictInfo,
    raceTime: number,
    dt: number
  ): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('visible');
    }
    if (this.helpFadeTimer > 0) {
      this.helpFadeTimer -= dt;
      if (this.helpFadeTimer <= 0) this.helpEl.classList.add('fade');
    }

    const kmh = Math.round(player.speed * 3.6);
    this.speedEl.textContent = String(kmh).padStart(2, '0');
    const rpm = Math.round(player.speed * 5.2 + (player.sprinting ? 18 : 0));
    this.cadenceEl.textContent = String(rpm).padStart(2, '0');
    this.staminaFillEl.style.transform = `scaleX(${player.stamina.toFixed(3)})`;

    const rankStr = ordinal(player.rank);
    if (rankStr !== this.lastRank) {
      this.lastRank = rankStr;
      this.posRankEl.textContent = rankStr;
    }

    const lap = Math.min(TOTAL_LAPS, Math.floor(Math.max(0, player.totalS) / track.length) + 1);
    const lapStr = `LAP ${lap} / ${TOTAL_LAPS}`;
    if (lapStr !== this.lastLap) {
      this.lastLap = lapStr;
      this.lapEl.textContent = lapStr;
    }

    if (district.label !== this.lastDistrict) {
      this.lastDistrict = district.label;
      this.districtEl.textContent = district.label;
    }

    const pct = Math.min(100, Math.max(0, (player.totalS / (track.length * TOTAL_LAPS)) * 100));
    this.progressFillEl.style.width = `${pct.toFixed(1)}%`;

    this.timerEl.textContent = formatTime(raceTime);
    const leader = racers.reduce((best, r) => (r.totalS > best.totalS ? r : best), racers[0]);
    if (leader.id === player.id) {
      this.gapEl.textContent = 'MEMIMPIN PELOTON';
    } else {
      const gapSec = Math.max(0, (leader.totalS - player.totalS) / Math.max(10, player.speed));
      this.gapEl.textContent = `PEMIMPIN  +${gapSec.toFixed(1)}D`;
    }

    // Update Minimap Rider Dots
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const dot = this.riderDots[i];
      if (!dot) continue;
      track.sampleRacerPose(r, this.tmpSample);
      const [mx, my] = track.worldToMinimap(this.tmpSample.pos);
      dot.setAttribute('cx', mx.toFixed(1));
      dot.setAttribute('cy', my.toFixed(1));
    }
  }
}
