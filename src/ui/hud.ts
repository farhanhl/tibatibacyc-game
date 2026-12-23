import * as THREE from 'three';
import { BikeToWorkController, CareerMinimapPin } from '../modes/career/bikeToWorkSim';
import { CoastalGravelSimulation } from '../modes/coastal/coastalGravelSim';
import { CoastalGravelTrack } from '../modes/coastal/coastalGravelTrack';
import { CourierRushController } from '../modes/career/courierSim';
import { DownhillSimulation } from '../modes/downhill/downhillSim';
import { DownhillTrack } from '../modes/downhill/downhillTrack';
import { FreeRoamSimulation, FreeRoamWorld, worldToMinimapFreeRoam } from '../modes/freeroam/freeroam';
import { FreeRoamEventManager } from '../modes/freeroam/freeRoamEvents';
import { createIconSvg } from '../core/icons';
import { KoplingController } from '../modes/career/koplingSim';
import {
  formatOrdinal,
  localizeBikeLabel,
  localizeDifficulty,
  localizeDistrictLabel,
  localizeDownhillSectorLabel,
  localizeFlowLabel,
  localizeFreeRoamZone,
  localizeMission,
  localizeSegmentName,
  t,
} from '../core/i18n';
import { TOTAL_LAPS } from '../modes/race/race';
import { CityTrack } from '../modes/race/track';
import { BikeType, CareerDifficulty, CoastalSample, DistrictInfo, DownhillSample, GameMode, RacerState, RaceStats, TimeOfDay, TrackSample, WeatherMode } from '../core/types';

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
  return formatOrdinal(n);
}

export class HudController {
  private readonly loadingEl = el('loading');
  private readonly loadingFillEl = document.getElementById('loading-bar-fill') as HTMLElement | null;
  private readonly loadingStatusEl = document.getElementById('loading-status') as HTMLElement | null;
  private readonly titleEl = el('title');
  private readonly garageEl = el('garage');
  private readonly shopGarageEl = el('shop-garage');
  private readonly careerModePickerEl = document.getElementById('career-mode-picker') as HTMLElement | null;
  private readonly careerDiffPickerEl = document.getElementById('career-difficulty-picker') as HTMLElement | null;
  private readonly hudDiffBadgeEl = document.getElementById('hud-diff-badge') as HTMLElement | null;
  private readonly shopStatSpeedEl = el('shop-stat-speed');
  private readonly shopStatAccelEl = el('shop-stat-accel');
  private readonly shopStatHopEl = el('shop-stat-hop');
  private readonly shopStatAgileEl = el('shop-stat-agile');
  private readonly countdownEl = el('countdown');
  private readonly hudEl = el('hud');
  private readonly districtEl = el('district-label');
  private readonly lapEl = el('lap-label');
  private readonly posRankEl = el('pos-rank');
  private readonly rankWrapEl = this.posRankEl.parentElement as HTMLElement | null;
  private readonly hudTopCenterEl = this.posRankEl.closest('.hud-top-center') as HTMLElement | null;
  private readonly posDenomEl = el('pos-denom');
  private readonly progressFillEl = el('progress-fill');
  private readonly toastEl = el('toast');
  private readonly speedEl = el('speed');
  private readonly cadenceEl = el('cadence');
  private readonly staminaFillEl = el('stamina-fill');
  private readonly timerEl = el('timer');
  private readonly hudTimerEl = this.timerEl.closest('.hud-timer') as HTMLElement | null;
  private readonly gapEl = el('gap');
  private readonly helpEl = el('help');
  private readonly roamCompassEl = el('roam-compass');
  private readonly compassArrowEl = el('compass-arrow');
  private readonly compassLabelEl = el('compass-label');
  private readonly compassDistEl = el('compass-dist');
  private readonly challengeBannerEl = el('roam-challenge-banner');
  private readonly challengeTitleEl = el('challenge-title');
  private readonly challengeTimerEl = el('challenge-timer');
  private readonly challengeMetaEl = el('challenge-meta');
  private readonly roamComboEl = el('roam-combo');
  private readonly comboCountEl = el('combo-count');
  private readonly comboLabelEl = el('combo-label');
  private readonly roamPromptEl = el('roam-prompt');
  private readonly minimapRaceEl = el('minimap-race');
  private readonly minimapFreeroamEl = el('minimap-freeroam');
  private readonly minimapDownhillEl = el('minimap-downhill');
  private readonly minimapCoastalEl = el('minimap-coastal');
  private readonly downhillWindEl = el('downhill-wind');
  private lastWindDir = 0;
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
  private readonly btnFinishRoamEl = el<HTMLButtonElement>('btn-finish-roam');
  private readonly btnPauseControlsEl = document.getElementById('btn-pause-controls') as HTMLButtonElement | null;
  private readonly btnRestartEl = el<HTMLButtonElement>('btn-restart');
  private readonly btnModeEl = el<HTMLButtonElement>('btn-mode');
  private readonly pauseMenuEl = el<HTMLElement>('pause-menu');
  private readonly pauseRestartBtnEl = el<HTMLButtonElement>('pause-restart-btn');
  private readonly pauseFullMapContentEl = document.getElementById('pause-fullmap-content') as SVGGElement | null;
  private readonly pauseFullMapLabelsEl = document.getElementById('pause-fullmap-labels') as SVGGElement | null;
  private readonly pauseMapViewportEl = document.getElementById('pause-map-viewport') as HTMLElement | null;
  private readonly pauseMapStageEl = document.getElementById('pause-map-stage') as HTMLElement | null;
  private readonly pauseLegendEl = document.getElementById('pause-map-legend') as HTMLElement | null;
  private readonly pauseModeTagEl = document.getElementById('pause-mode-tag') as HTMLElement | null;
  private pauseMapZoom = 1;
  private pauseMapPanX = 0;
  private pauseMapPanY = 0;
  private pauseMapBound = false;
  private readonly garageGoBtnEl = el<HTMLButtonElement>('garage-go-btn');
  private readonly garageSubEl = el('garage-sub');
  private readonly helpDismountEl = el('help-dismount');
  private readonly helpInteractEl = el('help-interact');
  private readonly touchDismountEl = el<HTMLButtonElement>('touch-dismount');
  private readonly touchInteractEl = el<HTMLButtonElement>('touch-interact');
  private readonly touchBellEl = el<HTMLButtonElement>('touch-bell');
  private readonly touchWheelieEl = el<HTMLButtonElement>('touch-wheelie');
  private readonly touchHopEl = el<HTMLButtonElement>('touch-hop');
  private readonly touchSprintEl = el<HTMLButtonElement>('touch-sprint');
  private readonly helpPedalEl = el('help-pedal');
  private readonly helpBrakeEl = el('help-brake');
  private readonly helpHopEl = el('help-hop');
  private readonly helpWheelieEl = el('help-wheelie');
  private readonly helpBellEl = el('help-bell');
  private readonly roamNetPanelEl = el('roam-net-panel');
  private readonly hudRoomBadgeEl = el('hud-room-badge');
  private readonly hudRoomCodeEl = el('hud-room-code');
  private readonly hudRoomCountEl = el('hud-room-count');
  private readonly draftMeterWrapEl = document.getElementById('draft-meter-wrap');
  private readonly draftMeterFillEl = document.getElementById('draft-meter-fill');
  private readonly draftMeterLabelEl = document.getElementById('draft-meter-label');
  private readonly mudSplatterEl = document.getElementById('mud-splatter-overlay');
  private readonly mpSocialBarEl = document.getElementById('mp-social-bar');
  private readonly raceLapsRowEl = document.getElementById('race-laps-row');
  private readonly courierHudBarEl = document.getElementById('courier-hud-bar');
  private readonly courierOrderTierEl = document.getElementById('courier-order-tier');
  private readonly courierOrderTitleEl = document.getElementById('courier-order-title');
  private readonly courierCondWrapEl = document.getElementById('courier-cond-wrap');
  private readonly courierCondLabelEl = document.getElementById('courier-cond-label');
  private readonly courierCondFillEl = document.getElementById('courier-cond-fill');
  private readonly courierStreakBadgeEl = document.getElementById('courier-streak-badge');
  private readonly koplingNoticeEl = document.getElementById('kopling-bike-notice');

  private readonly riderDots: SVGCircleElement[] = [];
  private readonly downhillDots: SVGCircleElement[] = [];
  private readonly coastalDots: SVGCircleElement[] = [];
  private coastalMapScale = { minX: -100, minZ: -350, scale: 0.12, ox: 10, oz: 10 };
  private readonly freeRoamSpotDots: SVGCircleElement[] = [];
  private readonly courierPinDots: SVGCircleElement[] = [];
  private clubRaceRouteEl: SVGPolylineElement | null = null;
  private clubRaceDotsGroup: SVGGElement | null = null;
  private readonly clubRaceDots: SVGCircleElement[] = [];
  private readonly freeRoamPeerDots: SVGCircleElement[] = [];
  private freeRoamPeersGroup: SVGGElement | null = null;
  private freeRoamEventPinsGroup: SVGGElement | null = null;
  private readonly freeRoamEventPinEls: SVGCircleElement[] = [];
  private freeRoamPlayerMarker: SVGPolygonElement | null = null;
  private freeRoamBikeMarker: SVGCircleElement | null = null;
  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  private readonly tmpDownhillSample: DownhillSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
    bankAngle: 0,
    halfWidth: 4.4,
    surface: 'hardpack',
    curvature: 0,
    sectorId: 0,
    elevation: 300,
  };

  private toastTimer = 0;
  private helpFadeTimer = 0;
  private lastRank = '';
  private lastLap = '';
  private lastDistrict = '';
  private lastSpeed = '';
  private lastRpm = '';
  private lastGap = '';
  private lastTimer = '';
  private lastPrompt = '';
  private lastCompassLabel = '';
  private lastCompassDist = '';
  private lastCompassKind = '';
  private lastStaminaStr = '';
  private lastProgressStr = '';
  private lastDotCoords: string[] = [];
  private isFreeRoamMode = false;
  private currentMode: GameMode = 'race';
  private currentDifficulty: CareerDifficulty = 'medium';
  private currentRaceLaps = TOTAL_LAPS;
  private currentBike: BikeType = 'seli';
  private currentMuted = false;
  private currentOnFoot = false;
  private currentControlState: 'bike' | 'foot' | 'boat' = 'bike';
  private lastDismountHidden: boolean | null = null;
  private lastDismountLabel = '';
  private lastOnlineBadge: { roomCode: string; playerCount: number; isHost: boolean } | null = null;

  refreshLanguage(): void {
    this.lastRank = '';
    this.lastLap = '';
    this.lastDistrict = '';
    this.lastSpeed = '';
    this.lastRpm = '';
    this.lastGap = '';
    this.lastTimer = '';
    this.lastPrompt = '';
    this.lastCompassLabel = '';
    this.lastCompassDist = '';
    this.lastCompassKind = '';
    this.lastDismountLabel = '';
    this.lastStaminaStr = '';
    this.lastProgressStr = '';
    this.lastDotCoords = [];
    this.setMode(this.currentMode);
    this.setDifficulty(this.currentDifficulty);
    this.updateGarageStats(this.currentBike);
    this.setMuted(this.currentMuted);
    this.setDismounted(this.currentOnFoot);
    this.setControlState(this.currentControlState);
    if (this.lastOnlineBadge) {
      this.setOnlineBadge(
        this.lastOnlineBadge.roomCode,
        this.lastOnlineBadge.playerCount,
        this.lastOnlineBadge.isHost
      );
    }
  }

  setDifficulty(diff: CareerDifficulty): void {
    this.currentDifficulty = diff;
    this.syncHudDiffBadge();
  }

  private syncHudDiffBadge(): void {
    if (!this.hudDiffBadgeEl) return;
    const isRoam = this.currentMode === 'freeroam';
    this.hudDiffBadgeEl.hidden = isRoam;
    if (isRoam) return;
    this.hudDiffBadgeEl.textContent = localizeDifficulty(this.currentDifficulty);
    this.hudDiffBadgeEl.classList.remove('is-easy', 'is-medium', 'is-high');
    this.hudDiffBadgeEl.classList.add(`is-${this.currentDifficulty}`);
  }

  private renderDiffPill(): string {
    return `<span class="finish-diff-pill is-${this.currentDifficulty}">${localizeDifficulty(this.currentDifficulty)}</span>`;
  }

  private resetDynamicCaches(): void {
    this.lastRank = '';
    this.lastLap = '';
    this.lastDistrict = '';
    this.lastSpeed = '';
    this.lastRpm = '';
    this.lastGap = '';
    this.lastTimer = '';
    this.lastPrompt = '';
    this.lastCompassLabel = '';
    this.lastCompassDist = '';
    this.lastCompassKind = '';
    this.lastWindDir = 0;
    this.toastTimer = 0;
    this.toastEl.classList.remove('visible');
    document.getElementById('wind-icon-wrap')?.replaceChildren(createIconSvg('Wind'));
  }

  setMode(mode: GameMode): void {
    this.currentMode = mode;
    this.resetDynamicCaches();
    const isRoam = mode === 'freeroam';
    const isCourier = mode === 'courier';
    const isBtw = mode === 'bike_to_work';
    const isKopling = mode === 'kopling';
    const isCoastal = mode === 'coastal_gravel';
    const isCity = isRoam || isCourier || isBtw || isKopling;
    const isDownhill = mode === 'downhill';
    this.isFreeRoamMode = isCity;
    this.minimapRaceEl.toggleAttribute('hidden', isCity || isDownhill || isCoastal);
    this.minimapRaceEl.style.display = isCity || isDownhill || isCoastal ? 'none' : '';
    this.minimapFreeroamEl.toggleAttribute('hidden', !isCity);
    this.minimapFreeroamEl.style.display = isCity ? '' : 'none';
    this.minimapDownhillEl.toggleAttribute('hidden', !isDownhill);
    this.minimapDownhillEl.style.display = isDownhill ? '' : 'none';
    this.minimapCoastalEl.toggleAttribute('hidden', !isCoastal);
    this.minimapCoastalEl.style.display = isCoastal ? '' : 'none';
    for (const dot of this.freeRoamSpotDots) {
      dot.style.display = 'none';
    }
    for (const dot of this.courierPinDots) {
      dot.style.display = isCourier || isBtw || isKopling ? '' : 'none';
    }
    if (this.courierHudBarEl) {
      this.courierHudBarEl.hidden = !(isCourier || isBtw || isKopling);
      this.courierHudBarEl.classList.remove('is-patrol-alert');
    }
    if (this.courierCondLabelEl) {
      this.courierCondLabelEl.textContent = isBtw
        ? t('btw_neat_label')
        : isKopling
          ? t('kopling_stock_label')
          : t('courier_condition_label');
    }
    this.posRankEl.classList.remove('is-urgent');
    this.garageGoBtnEl.textContent = isRoam
      ? t('garage_go_freeroam')
      : isCourier
        ? t('garage_go_courier')
        : isBtw
          ? t('garage_go_btw')
          : isKopling
            ? t('garage_go_kopling')
            : isCoastal
              ? t('garage_go_gravel')
              : isDownhill
                ? t('garage_go_downhill')
                : t('garage_go_race');
    this.garageSubEl.textContent = isRoam
      ? t('garage_sub_freeroam')
      : isCourier
        ? t('garage_sub_courier')
        : isBtw
          ? t('garage_sub_btw')
          : isKopling
            ? t('garage_sub_kopling')
            : isCoastal
              ? t('garage_sub_gravel_laps', { laps: this.currentRaceLaps === 3 ? 3 : 2 })
              : isDownhill
                ? t('garage_sub_downhill')
                : t('garage_sub_race_laps', { laps: this.currentRaceLaps });
    if (this.careerModePickerEl) {
      this.careerModePickerEl.toggleAttribute('hidden', isRoam);
    }
    if (this.careerDiffPickerEl) {
      this.careerDiffPickerEl.toggleAttribute('hidden', isRoam);
    }
    this.syncHudDiffBadge();
    this.garageEl.querySelector('#garage-heading')?.setAttribute('data-i18n', isRoam ? 'garage_heading' : 'garage_career_heading');
    const headingEl = document.getElementById('garage-heading');
    if (headingEl) {
      headingEl.textContent = isRoam ? t('garage_heading') : t('garage_career_heading');
    }
    this.posDenomEl.textContent = isRoam
      ? ''
      : isCourier
        ? t('courier_del_unit')
        : isBtw
          ? t('btw_clock_label')
          : isKopling
            ? t('kopling_cup_unit')
            : isDownhill
              ? '/ 6'
              : '/ 8';
    this.helpDismountEl.toggleAttribute('hidden', !isRoam);
    if (this.rankWrapEl) this.rankWrapEl.hidden = isRoam;
    if (this.hudTopCenterEl) this.hudTopCenterEl.hidden = isRoam;
    if (this.hudTimerEl) this.hudTimerEl.hidden = isRoam;
    const progTrackEl = this.progressFillEl.parentElement;
    if (progTrackEl) progTrackEl.hidden = isRoam;
    this.helpInteractEl.toggleAttribute('hidden', !isRoam);
    this.touchDismountEl.toggleAttribute('hidden', !isRoam);
    this.lastDismountHidden = !isRoam;
    this.lastDismountLabel = '';
    this.roamCompassEl.toggleAttribute('hidden', !isCity);
    this.roamNetPanelEl.toggleAttribute('hidden', !isRoam);
    if (this.raceLapsRowEl) {
      this.raceLapsRowEl.toggleAttribute('hidden', mode !== 'race' && mode !== 'coastal_gravel');
      const pill5 = this.raceLapsRowEl.querySelector<HTMLButtonElement>('[data-laps="5"]');
      if (pill5) pill5.hidden = isCoastal;
    }
    if (!isDownhill) {
      this.updateMudSplatter(0);
    }
    if (mode !== 'race' && mode !== 'coastal_gravel') {
      this.updateDraftMeter(0, false);
    }
    this.setControlState('bike');
    if (!isRoam) {
      this.setOnlineSocialVisible(false);
      this.hudRoomBadgeEl.hidden = true;
    }
    this.downhillWindEl.hidden = true;
    this.challengeBannerEl.hidden = true;
    this.roamComboEl.hidden = true;
    this.roamPromptEl.hidden = true;
    this.touchInteractEl.hidden = true;
    this.touchInteractEl.textContent = t('hud_touch_action');
  }

  setGarageGoLabel(label: string): void {
    this.garageGoBtnEl.textContent = label;
  }

  setOnlineBadge(roomCode: string | null, playerCount: number, isHost: boolean): void {
    if (!roomCode) {
      this.lastOnlineBadge = null;
      this.hudRoomBadgeEl.hidden = true;
      return;
    }
    this.lastOnlineBadge = { roomCode, playerCount, isHost };
    this.hudRoomBadgeEl.hidden = false;
    this.hudRoomCodeEl.textContent = isHost
      ? t('hud_room_host', { code: roomCode })
      : t('hud_room_code', { code: roomCode });
    this.hudRoomCountEl.textContent = t('hud_room_online', { count: playerCount });
  }

  updateFreeRoamPeers(peers: Array<{ x: number; z: number; color: string }>): void {
    if (!this.freeRoamPeersGroup) return;
    const svgNS = 'http://www.w3.org/2000/svg';
    while (this.freeRoamPeerDots.length < peers.length) {
      const dot = document.createElementNS(svgNS, 'circle');
      dot.setAttribute('r', '2.8');
      dot.setAttribute('stroke', '#ffffff');
      dot.setAttribute('stroke-width', '0.8');
      this.freeRoamPeersGroup.appendChild(dot);
      this.freeRoamPeerDots.push(dot);
    }
    while (this.freeRoamPeerDots.length > peers.length) {
      const extra = this.freeRoamPeerDots.pop();
      extra?.remove();
    }
    for (let i = 0; i < peers.length; i++) {
      const [mx, my] = worldToMinimapFreeRoam(peers[i].x, peers[i].z);
      const dot = this.freeRoamPeerDots[i];
      dot.setAttribute('cx', mx.toFixed(1));
      dot.setAttribute('cy', my.toFixed(1));
      dot.setAttribute('fill', peers[i].color);
    }
  }

  setTimeOfDay(_tod: TimeOfDay): void {}

  setControlState(state: 'bike' | 'foot' | 'boat'): void {
    this.currentControlState = state;
    const onBike = state === 'bike';
    const onFoot = state === 'foot';
    this.touchBellEl.hidden = !onBike;
    this.touchWheelieEl.hidden = !onBike;
    this.touchHopEl.hidden = !onBike;
    this.touchSprintEl.hidden = state === 'boat';
    if (onFoot) {
      this.touchSprintEl.textContent = t('hud_touch_run');
    } else if (onBike) {
      this.touchSprintEl.textContent = t('hud_touch_sprint');
    }
    this.helpBrakeEl.hidden = !onBike;
    this.helpHopEl.hidden = !onBike;
    this.helpWheelieEl.hidden = !onBike;
    this.helpBellEl.hidden = !onBike;
    this.helpPedalEl.innerHTML = onFoot ? t('help_walk') : t('help_pedal');
  }

  setDismounted(onFoot: boolean): void {
    this.currentOnFoot = onFoot;
    this.setControlState(onFoot ? 'foot' : 'bike');
    const label = onFoot ? t('hud_mount_btn') : t('hud_dismount_btn');
    this.touchDismountEl.textContent = label;
    this.lastDismountLabel = label;
    if (this.currentMode === 'freeroam' && !onFoot) {
      this.touchDismountEl.hidden = false;
      this.lastDismountHidden = false;
    } else if (this.isFreeRoamMode && onFoot) {
      this.touchDismountEl.hidden = false;
      this.lastDismountHidden = false;
    }
  }

  initFreeRoamMinimap(world: FreeRoamWorld): void {
    const svgNS = 'http://www.w3.org/2000/svg';
    this.minimapFreeroamEl.innerHTML = '';
    this.freeRoamSpotDots.length = 0;
    this.courierPinDots.length = 0;

    const addEl = (tag: string, attrs: Record<string, string>): SVGElement => {
      const node = document.createElementNS(svgNS, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      this.minimapFreeroamEl.appendChild(node);
      return node;
    };

    // Hutan Kota & Gravel Park Bekasi (-468..-296, -262..242)
    const [hx1, hz1] = worldToMinimapFreeRoam(-468, -262);
    const [hx2, hz2] = worldToMinimapFreeRoam(-296, 242);
    addEl('rect', {
      x: hx1.toFixed(1),
      y: hz1.toFixed(1),
      width: (hx2 - hx1).toFixed(1),
      height: (hz2 - hz1).toFixed(1),
      fill: 'rgba(36, 107, 53, 0.5)',
      rx: '2',
    });

    if (world.forestRiverMinimapPoints.length > 1) {
      addEl('polyline', {
        points: world.forestRiverMinimapPoints.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '),
        fill: 'none',
        stroke: 'rgba(56, 189, 248, 0.72)',
        'stroke-width': '2.2',
        'stroke-linecap': 'round',
      });
    }

    if (world.gravelMinimapPoints.length > 1) {
      addEl('polyline', {
        points: world.gravelMinimapPoints.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '),
        fill: 'none',
        stroke: '#c89b6e',
        'stroke-width': '1.4',
        'stroke-dasharray': '2 1.5',
      });
    }

    for (const path of world.gravelConnectorMinimapPaths) {
      if (path.length < 2) continue;
      addEl('polyline', {
        points: path.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '),
        fill: 'none',
        stroke: '#c89b6e',
        'stroke-width': '1.3',
        'stroke-dasharray': '2 1.5',
      });
    }

    // Alun-Alun park rect (-245.. -35, +35.. +225)
    const [ax1, az1] = worldToMinimapFreeRoam(-245, 35);
    const [ax2, az2] = worldToMinimapFreeRoam(-35, 225);
    addEl('rect', {
      x: ax1.toFixed(1),
      y: az1.toFixed(1),
      width: (ax2 - ax1).toFixed(1),
      height: (az2 - az1).toFixed(1),
      fill: 'rgba(75, 127, 71, 0.42)',
      rx: '2',
    });

    // Kalimalang Canal
    const [cx1, cz1] = worldToMinimapFreeRoam(-390, 305);
    const [cx2, cz2] = worldToMinimapFreeRoam(390, 305);
    addEl('line', {
      x1: cx1.toFixed(1),
      y1: cz1.toFixed(1),
      x2: cx2.toFixed(1),
      y2: cz2.toFixed(1),
      stroke: 'rgba(56, 189, 248, 0.55)',
      'stroke-width': '3.4',
    });

    // Main Road Grid
    const roads: Array<[number, number, number, number]> = [
      [-390, -280, 390, -280],
      [-390, 0, 390, 0],
      [-390, 260, 390, 260],
      [-340, 342, 340, 342],
      [-280, -350, -280, 342],
      [0, -350, 0, 342],
      [280, -350, 280, 342],
    ];
    for (const [x1, z1, x2, z2] of roads) {
      const [mx1, my1] = worldToMinimapFreeRoam(x1, z1);
      const [mx2, my2] = worldToMinimapFreeRoam(x2, z2);
      addEl('line', {
        x1: mx1.toFixed(1),
        y1: my1.toFixed(1),
        x2: mx2.toFixed(1),
        y2: my2.toFixed(1),
        stroke: 'rgba(255,255,255,0.36)',
        'stroke-width': '2.0',
      });
    }

    // Flyover KH Noer Ali dashed orange
    const [fx1, fz1] = worldToMinimapFreeRoam(140, -260);
    const [fx2, fz2] = worldToMinimapFreeRoam(140, 240);
    addEl('line', {
      x1: fx1.toFixed(1),
      y1: fz1.toFixed(1),
      x2: fx2.toFixed(1),
      y2: fz2.toFixed(1),
      stroke: '#fb923c',
      'stroke-width': '1.8',
      'stroke-dasharray': '2.5 2',
    });

    // Gang Harapan
    const [gx1, gz1] = worldToMinimapFreeRoam(12, -140);
    const [gx2, gz2] = worldToMinimapFreeRoam(268, -140);
    addEl('line', {
      x1: gx1.toFixed(1),
      y1: gz1.toFixed(1),
      x2: gx2.toFixed(1),
      y2: gz2.toFixed(1),
      stroke: '#facc15',
      'stroke-width': '1.4',
      'stroke-dasharray': '2 2',
    });

    // Bundaran Summarecon
    const [bx, bz] = worldToMinimapFreeRoam(0, -280);
    addEl('circle', {
      cx: bx.toFixed(1),
      cy: bz.toFixed(1),
      r: '4.5',
      fill: 'rgba(217, 70, 62, 0.5)',
      stroke: 'rgba(255,255,255,0.6)',
      'stroke-width': '1.2',
    });

    // 6 Discovery Spot pins
    for (const sp of world.spots) {
      const [sx, sz] = worldToMinimapFreeRoam(sp.x, sp.z);
      const pin = addEl('circle', {
        cx: sx.toFixed(1),
        cy: sz.toFixed(1),
        r: '2.6',
        fill: sp.discovered ? '#22c55e' : '#facc15',
        stroke: '#0c0e12',
        'stroke-width': '0.8',
      }) as SVGCircleElement;
      this.freeRoamSpotDots.push(pin);
    }

    // Parked bicycle pin (visible when dismounted)
    this.freeRoamBikeMarker = addEl('circle', {
      cx: '50',
      cy: '50',
      r: '2.6',
      fill: '#38bdf8',
      stroke: '#ffffff',
      'stroke-width': '0.9',
      hidden: '',
    }) as SVGCircleElement;

    // Remote multiplayer peers layer
    this.freeRoamPeerDots.length = 0;
    this.freeRoamPeersGroup = addEl('g', {}) as SVGGElement;

    // Active offline club race route & rivals layer
    this.clubRaceRouteEl = addEl('polyline', {
      points: '',
      fill: 'none',
      stroke: '#22d3ee',
      'stroke-width': '1.9',
      'stroke-dasharray': '2.2 1.4',
      hidden: '',
    }) as SVGPolylineElement;
    this.clubRaceDots.length = 0;
    this.clubRaceDotsGroup = addEl('g', {}) as SVGGElement;

    // Active Free Roam Random Event pins layer
    this.freeRoamEventPinEls.length = 0;
    this.freeRoamEventPinsGroup = addEl('g', { id: 'freeroam-event-pins' }) as SVGGElement;

    // Player directional triangle marker
    this.freeRoamPlayerMarker = addEl('polygon', {
      points: '0,-4.5 3.4,3.5 0,1.8 -3.4,3.5',
      fill: '#e04d45',
      stroke: '#ffffff',
      'stroke-width': '1.1',
    }) as SVGPolygonElement;
  }

  initCoastalMinimap(track: CoastalGravelTrack, racers: RacerState[]): void {
    this.minimapCoastalEl.innerHTML = '';
    this.coastalDots.length = 0;

    const raw = track.getMinimapPoints(140);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, z] of raw) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const span = Math.max(1, maxX - minX, maxZ - minZ);
    const scale = 80 / span;
    const ox = 50 - ((maxX + minX) * 0.5) * scale;
    const oz = 50 - ((maxZ + minZ) * 0.5) * scale;
    this.coastalMapScale = { minX, minZ, scale, ox, oz };

    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    poly.setAttribute(
      'points',
      raw.map(([x, z]) => `${(x * scale + ox).toFixed(1)},${(z * scale + oz).toFixed(1)}`).join(' ')
    );
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', 'rgba(56, 189, 248, 0.55)');
    poly.setAttribute('stroke-width', '3.2');
    poly.setAttribute('stroke-linejoin', 'round');
    this.minimapCoastalEl.appendChild(poly);

    for (const r of racers) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('r', r.isPlayer ? '3.8' : '2.6');
      c.setAttribute('fill', r.isPlayer ? '#ef4444' : r.jerseyColor);
      c.setAttribute('stroke', '#0c0e12');
      c.setAttribute('stroke-width', r.isPlayer ? '1.1' : '0.6');
      this.minimapCoastalEl.appendChild(c);
      this.coastalDots.push(c);
    }
  }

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
    this.lastDotCoords.length = 0;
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

  private setStaminaRatio(ratio: number): void {
    const s = Math.max(0, Math.min(1, ratio)).toFixed(3);
    if (s !== this.lastStaminaStr) {
      this.lastStaminaStr = s;
      this.staminaFillEl.style.transform = `scaleX(${s})`;
    }
  }

  private setProgressRatio(ratio: number): void {
    const s = Math.max(0, Math.min(1, ratio)).toFixed(3);
    if (s !== this.lastProgressStr) {
      this.lastProgressStr = s;
      this.progressFillEl.style.transform = `scaleX(${s})`;
    }
  }

  setLoadingProgress(pct: number, status: string): void {
    const clamped = Math.max(0, Math.min(100, pct));
    if (this.loadingFillEl) {
      this.loadingFillEl.style.width = `${clamped}%`;
    }
    if (this.loadingStatusEl) {
      this.loadingStatusEl.textContent = status;
    }
  }

  hideLoading(): void {
    this.loadingEl.hidden = true;
  }

  showLoadingError(msg: string): void {
    this.loadingEl.hidden = false;
    this.loadingEl.textContent = msg;
  }

  setRaceLapsSubtitle(laps: number): void {
    this.currentRaceLaps = laps;
    if (this.currentMode === 'race') {
      this.garageSubEl.textContent = t('garage_sub_race_laps', { laps });
    } else if (this.currentMode === 'coastal_gravel') {
      this.garageSubEl.textContent = t('garage_sub_gravel_laps', { laps: laps === 3 ? 3 : 2 });
    }
  }

  enterTitle(): void {
    this.toastTimer = 0;
    this.toastEl.classList.remove('visible');
    this.titleEl.hidden = false;
    this.garageEl.hidden = true;
    this.shopGarageEl.hidden = true;
    this.hudEl.hidden = true;
    this.modalEl.hidden = true;
    this.modalEl.classList.remove('is-paused');
    this.pauseMenuEl.hidden = true;
    this.countdownEl.hidden = true;
  }

  enterGarage(): void {
    this.toastTimer = 0;
    this.toastEl.classList.remove('visible');
    this.titleEl.hidden = true;
    this.garageEl.hidden = false;
    this.shopGarageEl.hidden = true;
    this.hudEl.hidden = true;
    this.modalEl.hidden = true;
    this.modalEl.classList.remove('is-paused');
    this.pauseMenuEl.hidden = true;
  }

  enterShopGarage(): void {
    this.titleEl.hidden = true;
    this.garageEl.hidden = true;
    this.shopGarageEl.hidden = false;
    this.hudEl.hidden = true;
    this.modalEl.hidden = true;
    this.modalEl.classList.remove('is-paused');
    this.pauseMenuEl.hidden = true;
  }

  leaveGarageToTitle(): void {
    this.enterTitle();
  }

  updateGarageStats(bikeType: BikeType): void {
    this.currentBike = bikeType;
  }

  updateShopBikeStats(bikeType: BikeType): void {
    const specs: Record<
      BikeType,
      { desc: string; speed: number; accel: number; hop: number; agile: number }
    > = {
      roadbike: { desc: t('bike_desc_roadbike'), speed: 96, accel: 78, hop: 72, agile: 75 },
      fixie: { desc: t('bike_desc_fixie'), speed: 86, accel: 95, hop: 76, agile: 88 },
      seli: { desc: t('bike_desc_seli'), speed: 80, accel: 88, hop: 98, agile: 98 },
      gravel: { desc: t('bike_desc_gravel'), speed: 89, accel: 88, hop: 86, agile: 90 },
      mtb: { desc: t('bike_desc_mtb'), speed: 84, accel: 92, hop: 94, agile: 93 },
      commuter: { desc: t('bike_desc_commuter'), speed: 85, accel: 86, hop: 84, agile: 92 },
      kopling: { desc: t('bike_desc_kopling'), speed: 72, accel: 76, hop: 62, agile: 84 },
    };
    const s = specs[bikeType];
    this.shopStatSpeedEl.style.width = `${s.speed}%`;
    this.shopStatAccelEl.style.width = `${s.accel}%`;
    this.shopStatHopEl.style.width = `${s.hop}%`;
    this.shopStatAgileEl.style.width = `${s.agile}%`;
  }

  enterCountdown(): void {
    this.titleEl.hidden = true;
    this.garageEl.hidden = true;
    this.shopGarageEl.hidden = true;
    this.hudEl.hidden = false;
    this.modalEl.hidden = true;
    this.modalEl.classList.remove('is-paused');
    this.pauseMenuEl.hidden = true;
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

  private applyPauseMapTransform(): void {
    if (!this.pauseMapViewportEl) return;
    this.pauseMapViewportEl.style.transform = `translate(${this.pauseMapPanX.toFixed(1)}px, ${this.pauseMapPanY.toFixed(1)}px) scale(${this.pauseMapZoom.toFixed(2)})`;
  }

  private bindPauseMapControls(): void {
    if (this.pauseMapBound) return;
    this.pauseMapBound = true;
    const zoomInBtn = document.getElementById('pause-zoom-in');
    const zoomOutBtn = document.getElementById('pause-zoom-out');
    const zoomResetBtn = document.getElementById('pause-zoom-reset');
    zoomInBtn?.addEventListener('click', () => {
      this.pauseMapZoom = Math.min(2.6, this.pauseMapZoom + 0.35);
      this.applyPauseMapTransform();
    });
    zoomOutBtn?.addEventListener('click', () => {
      this.pauseMapZoom = Math.max(1, this.pauseMapZoom - 0.35);
      if (this.pauseMapZoom <= 1.01) {
        this.pauseMapPanX = 0;
        this.pauseMapPanY = 0;
      }
      this.applyPauseMapTransform();
    });
    zoomResetBtn?.addEventListener('click', () => {
      this.pauseMapZoom = 1;
      this.pauseMapPanX = 0;
      this.pauseMapPanY = 0;
      this.applyPauseMapTransform();
    });

    const stage = this.pauseMapStageEl;
    if (stage) {
      let dragging = false;
      let startX = 0;
      let startY = 0;
      let basePanX = 0;
      let basePanY = 0;
      stage.addEventListener('pointerdown', (e) => {
        if ((e.target as HTMLElement | null)?.closest('.pause-map-controls')) return;
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        basePanX = this.pauseMapPanX;
        basePanY = this.pauseMapPanY;
        stage.classList.add('is-dragging');
        stage.setPointerCapture?.(e.pointerId);
      });
      stage.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const maxPan = 220 * this.pauseMapZoom;
        this.pauseMapPanX = THREE.MathUtils.clamp(basePanX + (e.clientX - startX), -maxPan, maxPan);
        this.pauseMapPanY = THREE.MathUtils.clamp(basePanY + (e.clientY - startY), -maxPan, maxPan);
        this.applyPauseMapTransform();
      });
      const stopDrag = (): void => {
        dragging = false;
        stage.classList.remove('is-dragging');
      };
      stage.addEventListener('pointerup', stopDrag);
      stage.addEventListener('pointercancel', stopDrag);
      stage.addEventListener(
        'wheel',
        (e) => {
          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.25 : -0.25;
          this.pauseMapZoom = THREE.MathUtils.clamp(this.pauseMapZoom + delta, 1, 2.6);
          if (this.pauseMapZoom <= 1.01) {
            this.pauseMapPanX = 0;
            this.pauseMapPanY = 0;
          }
          this.applyPauseMapTransform();
        },
        { passive: false }
      );
    }
  }

  private syncPauseFullMap(): void {
    this.bindPauseMapControls();
    this.pauseMapZoom = 1;
    this.pauseMapPanX = 0;
    this.pauseMapPanY = 0;
    this.applyPauseMapTransform();

    if (!this.pauseFullMapContentEl || !this.pauseFullMapLabelsEl) return;
    this.pauseFullMapContentEl.replaceChildren();
    this.pauseFullMapLabelsEl.replaceChildren();

    const isCity =
      this.currentMode === 'freeroam' ||
      this.currentMode === 'courier' ||
      this.currentMode === 'bike_to_work' ||
      this.currentMode === 'kopling';
    const srcGroup = isCity
      ? this.minimapFreeroamEl
      : this.currentMode === 'downhill'
        ? this.minimapDownhillEl
        : this.currentMode === 'coastal_gravel'
          ? this.minimapCoastalEl
          : this.minimapRaceEl;

    for (const child of Array.from(srcGroup.children)) {
      const clone = child.cloneNode(true) as Element;
      if (clone.hasAttribute('id')) clone.removeAttribute('id');
      clone.querySelectorAll('[id]').forEach((elNode) => elNode.removeAttribute('id'));
      this.pauseFullMapContentEl.appendChild(clone);
    }

    if (this.pauseLegendEl) this.pauseLegendEl.hidden = !isCity;
    if (this.pauseModeTagEl) {
      this.pauseModeTagEl.textContent = t('pause_map_title');
    }

    if (isCity) {
      const svgNS = 'http://www.w3.org/2000/svg';
      const landmarks: Array<[string, number, number]> = [
        ['HUTAN KOTA', -382, -10],
        ['BUNDARAN PIRAMIDA', 0, -280],
        ['STADION PATRIOT', -72, -88],
        ['ALUN-ALUN', -140, 130],
        ['MASJID AGUNG', -85, 224],
        ['GANG HARAPAN', 140, -140],
        ['FLYOVER', 140, 65],
        ['METROPOLITAN MALL', -178, 348],
        ['KALIMALANG', 148, 305],
        ['GRAND GALAXY', 280, 115],
      ];
      for (const [label, wx, wz] of landmarks) {
        const [mx, my] = worldToMinimapFreeRoam(wx, wz);
        const txt = document.createElementNS(svgNS, 'text');
        txt.setAttribute('x', mx.toFixed(1));
        txt.setAttribute('y', my.toFixed(1));
        txt.setAttribute('class', 'pause-map-label');
        txt.textContent = label;
        this.pauseFullMapLabelsEl.appendChild(txt);
      }
    }
  }

  showPauseModal(_player: RacerState, _raceTime: number): void {
    this.modalEl.classList.remove('is-paused');
    this.modalEl.hidden = true;
    this.pauseRestartBtnEl.hidden = false;
    this.syncPauseFullMap();
    this.pauseMenuEl.hidden = false;
  }

  showFreeRoamPauseModal(_sim: FreeRoamSimulation): void {
    this.modalEl.classList.remove('is-paused');
    this.modalEl.hidden = true;
    this.pauseRestartBtnEl.hidden = true;
    this.syncPauseFullMap();
    this.pauseMenuEl.hidden = false;
  }

  showCoastalPauseModal(_player: RacerState, _raceTime: number, _sim: CoastalGravelSimulation): void {
    this.modalEl.classList.remove('is-paused');
    this.modalEl.hidden = true;
    this.pauseRestartBtnEl.hidden = false;
    this.syncPauseFullMap();
    this.pauseMenuEl.hidden = false;
  }

  showCoastalFinishModal(
    racers: RacerState[],
    player: RacerState,
    stats: RaceStats,
    coinsEarned: number,
    isNewPb: boolean
  ): void {
    this.modalEl.classList.remove('is-paused');
    this.modalHeadingEl.textContent =
      player.rank <= 3
        ? t('coastal_finish_podium', { rank: player.rank })
        : t('coastal_finish_rank', { rank: player.rank });
    const pbStr = isNewPb ? t('finish_dh_new_pb') : '';
    this.modalSubEl.textContent = t('coastal_finish_sub', {
      time: t('finish_time_sub', { time: formatTime(player.finishTime) }),
      coins: coinsEarned,
      pb: pbStr,
    });
    this.btnResumeEl.hidden = true;
    this.btnFinishRoamEl.hidden = true;
    if (this.btnPauseControlsEl) this.btnPauseControlsEl.hidden = true;
    this.btnRestartEl.hidden = false;
    this.btnRestartEl.textContent = t('coastal_again');
    this.btnModeEl.hidden = true;

    const bikeLabel = localizeBikeLabel(stats.bikeType).toUpperCase();
    const badge =
      player.rank === 1
        ? t('coastal_badge_king')
        : player.rank <= 3
          ? t('coastal_badge_pro')
          : t('coastal_badge_rider');

    this.stravaCardEl.innerHTML = `
      <div class="strava-head">
        <span>${t('coastal_card_head', { bike: bikeLabel })}</span>
        <span><span class="strava-badge">${badge}</span>${this.renderDiffPill()}</span>
      </div>
      <div class="strava-grid">
        <div class="strava-stat"><small>${t('stat_distance')}</small><strong>${stats.distanceKm.toFixed(2)} km</strong></div>
        <div class="strava-stat"><small>${t('stat_avg_max')}</small><strong>${stats.avgSpeedKmh.toFixed(0)} / ${stats.maxSpeedKmh.toFixed(0)}</strong></div>
        <div class="strava-stat"><small>${t('stat_hop')}</small><strong>${stats.bunnyhops}×</strong></div>
        <div class="strava-stat"><small>${t('stat_finish_time')}</small><strong>${formatTime(player.finishTime)}</strong></div>
      </div>`;
    this.stravaCardEl.hidden = false;

    const sorted = [...racers].sort((a, b) => a.rank - b.rank);
    const leaderTime = sorted[0].finishTime > 0 ? sorted[0].finishTime : player.finishTime;
    this.leaderboardEl.innerHTML = sorted
      .map((r) => {
        const gap =
          r.rank === 1
            ? formatTime(r.finishTime || player.finishTime)
            : r.finished
              ? `+${Math.max(0.1, r.finishTime - leaderTime).toFixed(1)}s`
              : '+...';
        return `<div class="lb-row ${r.isPlayer ? 'player' : ''}">
          <div class="lb-left">
            <strong>${ordinal(r.rank)}</strong>
            <span class="lb-dot" style="background:${r.jerseyColor}"></span>
            <span>${r.isPlayer ? t('player_you') : r.name}</span>
          </div>
          <span>${gap}</span>
        </div>`;
      })
      .join('');
    this.leaderboardEl.hidden = false;
    this.modalEl.hidden = false;
  }

  updateCoastal(
    racers: RacerState[],
    player: RacerState,
    track: CoastalGravelTrack,
    sim: CoastalGravelSimulation,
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
    const speedStr = String(kmh).padStart(2, '0');
    if (speedStr !== this.lastSpeed) {
      this.lastSpeed = speedStr;
      this.speedEl.textContent = speedStr;
    }
    const rpm =
      (player.coasting && player.bikeType !== 'fixie') || player.speed < 0.3
        ? 0
        : Math.round(THREE.MathUtils.clamp(44 + player.speed * 3.2 + (player.sprinting ? 18 : 0), 0, 130));
    const rpmStr = String(rpm).padStart(2, '0');
    if (rpmStr !== this.lastRpm) {
      this.lastRpm = rpmStr;
      this.cadenceEl.textContent = rpmStr;
    }
    this.setStaminaRatio(player.stamina);

    const rankStr = ordinal(player.rank);
    if (rankStr !== this.lastRank) {
      this.lastRank = rankStr;
      this.posRankEl.textContent = rankStr;
    }
    const lapStr = t('hud_lap', { lap: sim.currentLap, total: sim.totalLaps });
    if (lapStr !== this.lastLap) {
      this.lastLap = lapStr;
      this.lapEl.textContent = lapStr;
    }
    const secKey = track.getSectorAt(player.totalS).labelKey;
    const secLabel = t(secKey);
    if (secLabel !== this.lastDistrict) {
      this.lastDistrict = secLabel;
      this.districtEl.textContent = secLabel;
    }
    const totalDist = track.length * sim.totalLaps;
    this.setProgressRatio(player.totalS / totalDist);

    const timerStr = formatTime(sim.raceTime);
    if (timerStr !== this.lastTimer) {
      this.lastTimer = timerStr;
      this.timerEl.textContent = timerStr;
    }
    const surfKey =
      sim.currentSurface === 'asphalt'
        ? 'surface_asphalt'
        : sim.currentSurface === 'sand'
          ? 'surface_sand'
          : sim.currentSurface === 'mud_water'
            ? 'surface_water'
            : sim.currentSurface === 'wood_pier'
              ? 'surface_pier'
              : 'surface_gravel';
    const gapStr = t(surfKey);
    if (gapStr !== this.lastGap) {
      this.lastGap = gapStr;
      this.gapEl.textContent = gapStr;
    }

    if (sim.currentWindSpeedKmh >= 12) {
      this.downhillWindEl.hidden = false;
      const windText = this.downhillWindEl.querySelector('#wind-text');
      if (windText) windText.textContent = t('coastal_wind', { kmh: Math.round(sim.currentWindSpeedKmh) });
    } else {
      this.downhillWindEl.hidden = true;
    }
    this.updateDraftMeter(player.draftMeter ?? 0, player.drafting);

    const tmp = this.tmpSample;
    const { scale, ox, oz } = this.coastalMapScale;
    for (let i = 0; i < racers.length; i++) {
      const dot = this.coastalDots[i];
      if (!dot) continue;
      track.sampleAt(racers[i].totalS, tmp as unknown as CoastalSample);
      const wx = tmp.pos.x + tmp.right.x * racers[i].lat;
      const wz = tmp.pos.z + tmp.right.z * racers[i].lat;
      dot.setAttribute('cx', (wx * scale + ox).toFixed(1));
      dot.setAttribute('cy', (wz * scale + oz).toFixed(1));
    }
  }

  setKoplingNotice(visible: boolean, ownsKoplingBike = false): void {
    if (!this.koplingNoticeEl) return;
    this.koplingNoticeEl.hidden = !visible;
    if (!visible) return;
    this.koplingNoticeEl.classList.toggle('is-owner', ownsKoplingBike);
    this.koplingNoticeEl.textContent = ownsKoplingBike
      ? t('kopling_owner_notice')
      : t('kopling_loaner_notice');
  }

  showBikeToWorkPauseModal(_btw: BikeToWorkController): void {
    this.modalEl.classList.remove('is-paused');
    this.modalEl.hidden = true;
    this.pauseRestartBtnEl.hidden = false;
    this.syncPauseFullMap();
    this.pauseMenuEl.hidden = false;
  }

  showBikeToWorkFinishModal(
    btw: BikeToWorkController,
    stats: RaceStats,
    coinsEarned: number,
    isNewPb: boolean
  ): void {
    this.modalEl.classList.remove('is-paused');
    const medal = btw.getMedal();
    const medalBadge =
      medal === 'gold'
        ? t('btw_badge_gold')
        : medal === 'silver'
          ? t('btw_badge_silver')
          : medal === 'bronze'
            ? t('btw_badge_bronze')
            : t('btw_badge_late');
    const pbStr = isNewPb ? t('finish_dh_new_pb') : '';
    const neatPct = Math.round(btw.neatness * 100);
    const reward = btw.getCoinsReward();
    this.modalHeadingEl.textContent = btw.arrivedOnTime ? t('btw_finish_ontime') : t('btw_finish_late');
    this.modalSubEl.textContent = t('btw_finish_sub', {
      clock: btw.getClockText(),
      neat: neatPct,
      coins: coinsEarned,
      pb: pbStr,
    });
    this.btnResumeEl.hidden = true;
    this.btnFinishRoamEl.hidden = true;
    if (this.btnPauseControlsEl) this.btnPauseControlsEl.hidden = true;
    this.btnRestartEl.hidden = false;
    this.btnRestartEl.textContent = t('btw_again');
    this.btnModeEl.hidden = true;

    const bikeLabel = localizeBikeLabel(stats.bikeType).toUpperCase();
    this.stravaCardEl.innerHTML = `
      <div class="strava-head">
        <span>${t('btw_card_head', { bike: bikeLabel })}</span>
        <span><span class="strava-badge">${medalBadge}</span>${this.renderDiffPill()}</span>
      </div>
      <div class="strava-grid">
        <div class="strava-stat"><small>${t('btw_stat_clock')}</small><strong>${btw.getClockText()}</strong></div>
        <div class="strava-stat"><small>${t('btw_stat_neat')}</small><strong>${neatPct}%</strong></div>
        <div class="strava-stat"><small>${t('btw_stat_salary')}</small><strong>+${reward.salary}</strong></div>
        <div class="strava-stat"><small>${t('btw_stat_bonus')}</small><strong>+${reward.timeBonus + reward.neatBonus}</strong></div>
        <div class="strava-stat"><small>${t('btw_stat_coffee')}</small><strong>${btw.grabbedCoffee ? t('btw_yes') : t('btw_no')}</strong></div>
        <div class="strava-stat"><small>${t('btw_stat_clean')}</small><strong>${btw.noFallClean ? t('btw_yes') : t('btw_no')}</strong></div>
      </div>`;
    this.stravaCardEl.hidden = false;
    this.leaderboardEl.hidden = true;
    this.modalEl.hidden = false;
  }

  showKoplingPauseModal(_kopling: KoplingController): void {
    this.modalEl.classList.remove('is-paused');
    this.modalEl.hidden = true;
    this.pauseRestartBtnEl.hidden = false;
    this.syncPauseFullMap();
    this.pauseMenuEl.hidden = false;
  }

  showKoplingFinishModal(
    kopling: KoplingController,
    stats: RaceStats,
    coinsEarned: number,
    ownerBonus: number,
    isNewPb: boolean
  ): void {
    this.modalEl.classList.remove('is-paused');
    const medal = kopling.getMedal();
    const medalBadge =
      medal === 'gold'
        ? t('kopling_badge_gold')
        : medal === 'silver'
          ? t('kopling_badge_silver')
          : medal === 'bronze'
            ? t('kopling_badge_bronze')
            : t('kopling_badge_shift');
    const pbStr = isNewPb ? t('finish_dh_new_pb') : '';
    this.modalHeadingEl.textContent = t('kopling_finish_title');
    this.modalSubEl.textContent = t('kopling_finish_sub', {
      cups: kopling.cupsSold,
      rev: kopling.revenue,
      coins: coinsEarned,
      pb: pbStr,
    });
    this.btnResumeEl.hidden = true;
    this.btnFinishRoamEl.hidden = true;
    if (this.btnPauseControlsEl) this.btnPauseControlsEl.hidden = true;
    this.btnRestartEl.hidden = false;
    this.btnRestartEl.textContent = t('kopling_again');
    this.btnModeEl.hidden = true;

    const bikeLabel = localizeBikeLabel(stats.bikeType).toUpperCase();
    this.stravaCardEl.innerHTML = `
      <div class="strava-head">
        <span>${t('kopling_card_head', { bike: bikeLabel })}</span>
        <span><span class="strava-badge">${medalBadge}</span>${this.renderDiffPill()}</span>
      </div>
      <div class="strava-grid">
        <div class="strava-stat"><small>${t('kopling_stat_cups')}</small><strong>${kopling.cupsSold}</strong></div>
        <div class="strava-stat"><small>${t('kopling_stat_rev')}</small><strong>${kopling.revenue}</strong></div>
        <div class="strava-stat"><small>${t('kopling_stat_streak')}</small><strong>${kopling.bestStreak}×</strong></div>
        <div class="strava-stat"><small>${t('kopling_stat_restocks')}</small><strong>${kopling.restocks}</strong></div>
        <div class="strava-stat"><small>${t('kopling_stat_escapes')}</small><strong>${kopling.patrolEscapes}</strong></div>
        <div class="strava-stat"><small>${t('kopling_stat_owner')}</small><strong>+${ownerBonus}</strong></div>
      </div>`;
    this.stravaCardEl.hidden = false;
    this.leaderboardEl.hidden = true;
    this.modalEl.hidden = false;
  }

  showCourierPauseModal(_courier: CourierRushController): void {
    this.modalEl.classList.remove('is-paused');
    this.modalEl.hidden = true;
    this.pauseRestartBtnEl.hidden = false;
    this.syncPauseFullMap();
    this.pauseMenuEl.hidden = false;
  }

  showCourierFinishModal(
    courier: CourierRushController,
    stats: RaceStats,
    coinsEarned: number,
    isNewPb: boolean
  ): void {
    this.modalEl.classList.remove('is-paused');
    const medal = courier.getMedal();
    const medalBadge =
      medal === 'gold'
        ? t('courier_badge_legend')
        : medal === 'silver'
          ? t('courier_badge_pro')
          : medal === 'bronze'
            ? t('courier_badge_rookie')
            : t('courier_badge_shift');
    const pbStr = isNewPb ? t('finish_dh_new_pb') : '';
    this.modalHeadingEl.textContent = t('courier_finish_title');
    this.modalSubEl.textContent = t('courier_finish_sub', {
      deliveries: courier.deliveries,
      score: courier.score,
      coins: coinsEarned,
      pb: pbStr,
    });
    this.btnResumeEl.hidden = true;
    this.btnFinishRoamEl.hidden = true;
    if (this.btnPauseControlsEl) this.btnPauseControlsEl.hidden = true;
    this.btnRestartEl.hidden = false;
    this.btnRestartEl.textContent = t('courier_again');
    this.btnModeEl.hidden = true;

    const bikeLabel = localizeBikeLabel(stats.bikeType).toUpperCase();
    this.stravaCardEl.innerHTML = `
      <div class="strava-head">
        <span>${t('courier_card_head', { bike: bikeLabel })}</span>
        <span><span class="strava-badge">${medalBadge}</span>${this.renderDiffPill()}</span>
      </div>
      <div class="strava-grid">
        <div class="strava-stat"><small>${t('courier_stat_deliveries')}</small><strong>${courier.deliveries}</strong></div>
        <div class="strava-stat"><small>${t('courier_stat_score')}</small><strong>${courier.score}</strong></div>
        <div class="strava-stat"><small>${t('courier_stat_streak')}</small><strong>${courier.bestStreak}×</strong></div>
        <div class="strava-stat"><small>${t('courier_stat_perfect')}</small><strong>${courier.perfectDeliveries}</strong></div>
        <div class="strava-stat"><small>${t('courier_stat_shortcuts')}</small><strong>${courier.shortcutsUsed}</strong></div>
        <div class="strava-stat"><small>${t('courier_stat_rivals')}</small><strong>${courier.rivalsPassed}</strong></div>
      </div>`;
    this.stravaCardEl.hidden = false;
    this.leaderboardEl.hidden = true;
    this.modalEl.hidden = false;
  }

  showFreeRoamFinishModal(sim: FreeRoamSimulation): void {
    this.modalEl.classList.remove('is-paused');
    const found = sim.stats.spotsFound ?? 0;
    const total = sim.stats.totalSpots ?? 7;
    this.modalHeadingEl.textContent =
      found >= total ? t('finish_roam_all') : t('finish_roam_done');
    this.modalSubEl.textContent = t('finish_roam_sub', {
      time: formatTime(sim.elapsedTime),
      found,
      total,
    });
    this.btnResumeEl.hidden = true;
    this.btnFinishRoamEl.hidden = true;
    if (this.btnPauseControlsEl) this.btnPauseControlsEl.hidden = true;
    this.btnRestartEl.hidden = false;
    this.btnRestartEl.textContent = t('finish_roam_again');
    this.btnModeEl.hidden = false;

    const bikeLabel = localizeBikeLabel(sim.stats.bikeType).toUpperCase();
    const badge =
      found >= total
        ? t('badge_master')
        : sim.stats.distanceKm >= 2
          ? t('badge_coffee')
          : t('badge_chill');

    this.stravaCardEl.innerHTML = `
      <div class="strava-head">
        <span>${t('card_roam_head', { bike: bikeLabel })}</span>
        <span class="strava-badge">${badge}</span>
      </div>
      <div class="strava-grid">
        <div class="strava-stat"><small>${t('stat_distance')}</small><strong>${sim.stats.distanceKm.toFixed(2)} km</strong></div>
        <div class="strava-stat"><small>${t('stat_avg_max')}</small><strong>${sim.stats.avgSpeedKmh.toFixed(0)} / ${sim.stats.maxSpeedKmh.toFixed(0)}</strong></div>
        <div class="strava-stat"><small>${t('stat_spots')}</small><strong>${found}/${total}</strong></div>
        <div class="strava-stat"><small>${t('stat_seg_miss')}</small><strong>${sim.stats.segmentsCleared ?? 0} / ${sim.stats.missionsDone ?? 0}</strong></div>
        <div class="strava-stat"><small>${t('stat_miss_photo')}</small><strong>${sim.stats.nearMisses}× / ${sim.stats.photosTaken}×</strong></div>
        <div class="strava-stat"><small>${t('stat_combo_hop')}</small><strong>${sim.stats.comboBest ?? 0}× / ${sim.stats.bunnyhops}×</strong></div>
      </div>`;
    this.stravaCardEl.hidden = false;
    this.leaderboardEl.hidden = true;
    this.modalEl.hidden = false;
  }

  private getFunnyTitle(rank: number, stats: RaceStats): string {
    if (stats.photosTaken >= 2) return t('title_foto');
    if (stats.shortcutsUsed >= 2) return t('title_shortcut');
    if (stats.wheelieSeconds >= 2.5) return t('title_wheelie');
    if (stats.bunnyhops >= 5) return t('title_hop');
    if (stats.nearMisses >= 4) return t('title_miss');
    if (rank === 1) return t('title_win');
    if (rank <= 3) return t('title_podium');
    return t('title_peloton');
  }

  showFinishModal(racers: RacerState[], player: RacerState, stats: RaceStats): void {
    this.modalEl.classList.remove('is-paused');
    this.modalHeadingEl.textContent =
      player.rank <= 3
        ? t('finish_podium', { rank: player.rank })
        : t('finish_rank', { rank: player.rank });
    this.modalSubEl.textContent = t('finish_time_sub', { time: formatTime(player.finishTime) });
    this.btnResumeEl.hidden = true;
    this.btnFinishRoamEl.hidden = true;
    if (this.btnPauseControlsEl) this.btnPauseControlsEl.hidden = true;
    this.btnRestartEl.hidden = false;
    this.btnRestartEl.textContent = t('modal_restart');
    this.btnModeEl.hidden = true;

    const bikeLabel = localizeBikeLabel(stats.bikeType).toUpperCase();
    const titleBadge = this.getFunnyTitle(player.rank, stats);
    this.stravaCardEl.innerHTML = `
      <div class="strava-head">
        <span>${t('card_race_head', { bike: bikeLabel })}</span>
        <span><span class="strava-badge">${titleBadge}</span>${this.renderDiffPill()}</span>
      </div>
      <div class="strava-grid">
        <div class="strava-stat"><small>${t('stat_distance')}</small><strong>${stats.distanceKm.toFixed(2)} km</strong></div>
        <div class="strava-stat"><small>${t('stat_avg_speed')}</small><strong>${stats.avgSpeedKmh.toFixed(1)} km/h</strong></div>
        <div class="strava-stat"><small>${t('stat_max_speed')}</small><strong>${stats.maxSpeedKmh.toFixed(1)} km/h</strong></div>
        <div class="strava-stat"><small>${t('stat_bunnyhop')}</small><strong>${stats.bunnyhops}×</strong></div>
        <div class="strava-stat"><small>${t('stat_near_miss')}</small><strong>${stats.nearMisses}×</strong></div>
        <div class="strava-stat"><small>${t('stat_photo_cfd')}</small><strong>${stats.photosTaken}×</strong></div>
      </div>`;
    this.stravaCardEl.hidden = false;

    const sorted = [...racers].sort((a, b) => a.rank - b.rank);
    const leaderDist = sorted[0].totalS;
    this.leaderboardEl.innerHTML = sorted
      .map((r) => {
        const timeStr = r.finished
          ? formatTime(r.finishTime)
          : `+${((leaderDist - r.totalS) / 14).toFixed(1)}s`;
        const displayName = r.isPlayer ? t('player_you') : r.name;
        return `<div class="lb-row ${r.isPlayer ? 'player' : ''}">
          <div class="lb-left">
            <strong>${ordinal(r.rank)}</strong>
            <span class="lb-dot" style="background:${r.jerseyColor}"></span>
            <span>${displayName}</span>
          </div>
          <span>${timeStr}</span>
        </div>`;
      })
      .join('');
    this.leaderboardEl.hidden = false;
    this.modalEl.hidden = false;
  }

  hideModal(): void {
    this.modalEl.classList.remove('is-paused');
    this.modalEl.hidden = true;
    this.pauseMenuEl.hidden = true;
  }

  setMuted(muted: boolean): void {
    this.currentMuted = muted;
    const muteBtn = document.getElementById('setting-mute-btn');
    if (muteBtn) {
      const iconWrap = document.getElementById('setting-mute-icon');
      const labelEl = document.getElementById('setting-mute-label');
      iconWrap?.replaceChildren(createIconSvg(muted ? 'VolumeX' : 'Volume2'));
      if (labelEl) {
        labelEl.textContent = muted ? t('sound_off') : t('sound_on');
      } else {
        muteBtn.textContent = muted ? t('sound_off') : t('sound_on');
      }
      muteBtn.classList.toggle('is-muted', muted);
    }
  }

  setWeather(_mode: WeatherMode): void {}

  showToast(msg: string, duration = 2.0): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('visible');
    this.toastTimer = duration;
  }

  updateDraftMeter(ratio: number, visible: boolean): void {
    if (!this.draftMeterWrapEl || !this.draftMeterFillEl) return;
    const show = visible && ratio > 0.02;
    this.draftMeterWrapEl.hidden = !show;
    if (!show) return;
    const clamped = Math.max(0, Math.min(1, ratio));
    this.draftMeterFillEl.style.transform = `scaleX(${clamped.toFixed(3)})`;
    const ready = clamped >= 0.85;
    this.draftMeterWrapEl.classList.toggle('ready', ready);
    if (this.draftMeterLabelEl) {
      this.draftMeterLabelEl.textContent = ready ? t('hud_draft_ready') : t('hud_draft_label');
    }
  }

  updateMudSplatter(intensity: number): void {
    if (!this.mudSplatterEl) return;
    const op = Math.max(0, Math.min(0.88, intensity * 0.85));
    this.mudSplatterEl.style.opacity = op.toFixed(3);
  }

  setOnlineSocialVisible(visible: boolean): void {
    if (this.mpSocialBarEl) {
      this.mpSocialBarEl.hidden = !visible;
    }
  }

  setDownhillWhipReady(ready: boolean): void {
    if (this.currentMode !== 'downhill') return;
    this.touchInteractEl.hidden = !ready;
    if (ready) {
      this.touchInteractEl.textContent = t('hud_touch_whip');
    }
  }

  update(
    racers: RacerState[],
    player: RacerState,
    track: CityTrack,
    district: DistrictInfo,
    raceTime: number,
    dt: number,
    totalLaps = TOTAL_LAPS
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
    const speedStr = String(kmh).padStart(2, '0');
    if (speedStr !== this.lastSpeed) {
      this.lastSpeed = speedStr;
      this.speedEl.textContent = speedStr;
    }
    track.sampleRacerPose(player, this.tmpSample);
    const rpm =
      player.coasting && player.bikeType !== 'fixie'
        ? 0
        : player.speed < 0.3
          ? 0
          : Math.round(
              THREE.MathUtils.clamp(
                (44 + player.speed * 3.2 + (player.sprinting ? 18 : 0)) *
                  (1 - THREE.MathUtils.clamp(this.tmpSample.slope, 0, 0.14) * 2.0),
                0,
                130
              )
            );
    const rpmStr = String(rpm).padStart(2, '0');
    if (rpmStr !== this.lastRpm) {
      this.lastRpm = rpmStr;
      this.cadenceEl.textContent = rpmStr;
    }
    this.setStaminaRatio(player.stamina);

    const rankStr = ordinal(player.rank);
    if (rankStr !== this.lastRank) {
      this.lastRank = rankStr;
      this.posRankEl.textContent = rankStr;
    }

    const lap = Math.min(totalLaps, Math.floor(Math.max(0, player.totalS) / track.length) + 1);
    const lapStr = t('hud_lap', { lap, total: totalLaps });
    if (lapStr !== this.lastLap) {
      this.lastLap = lapStr;
      this.lapEl.textContent = lapStr;
    }

    const districtLabel = localizeDistrictLabel(district.id);
    if (districtLabel !== this.lastDistrict) {
      this.lastDistrict = districtLabel;
      this.districtEl.textContent = districtLabel;
    }

    this.setProgressRatio(player.totalS / (track.length * totalLaps));
    this.updateDraftMeter(player.draftMeter ?? 0, true);

    const timerStr = formatTime(raceTime);
    if (timerStr !== this.lastTimer) {
      this.lastTimer = timerStr;
      this.timerEl.textContent = timerStr;
    }
    const leader = racers.reduce((best, r) => (r.totalS > best.totalS ? r : best), racers[0]);
    const gapStr =
      leader.id === player.id
        ? t('hud_leading_peloton')
        : t('hud_leader_gap', {
            sec: Math.max(0, (leader.totalS - player.totalS) / Math.max(10, player.speed)).toFixed(1),
          });
    if (gapStr !== this.lastGap) {
      this.lastGap = gapStr;
      this.gapEl.textContent = gapStr;
    }

    // Update Minimap Rider Dots
    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const dot = this.riderDots[i];
      if (!dot) continue;
      track.sampleRacerPose(r, this.tmpSample);
      const [mx, my] = track.worldToMinimap(this.tmpSample.pos);
      const mxStr = mx.toFixed(1);
      const myStr = my.toFixed(1);
      const coordKey = `${mxStr},${myStr}`;
      if (coordKey !== this.lastDotCoords[i]) {
        this.lastDotCoords[i] = coordKey;
        dot.setAttribute('cx', mxStr);
        dot.setAttribute('cy', myStr);
      }
    }
  }

  private syncCareerFootRecovery(sim: FreeRoamSimulation): boolean {
    const nextCtrl: 'bike' | 'foot' = sim.onFoot ? 'foot' : 'bike';
    if (nextCtrl !== this.currentControlState) {
      this.setControlState(nextCtrl);
    }
    if (this.freeRoamBikeMarker) {
      if (sim.onFoot) {
        const [bx, by] = worldToMinimapFreeRoam(sim.bikeX, sim.bikeZ);
        this.freeRoamBikeMarker.removeAttribute('hidden');
        this.freeRoamBikeMarker.removeAttribute('transform');
        this.freeRoamBikeMarker.setAttribute('cx', bx.toFixed(1));
        this.freeRoamBikeMarker.setAttribute('cy', by.toFixed(1));
      } else {
        this.freeRoamBikeMarker.setAttribute('hidden', '');
      }
    }
    const canMountBike =
      sim.onFoot && sim.getDistanceToBike() <= 4.4 && sim.onFlyover === sim.bikeOnFlyover;
    const dismountHidden = !canMountBike;
    if (dismountHidden !== this.lastDismountHidden) {
      this.lastDismountHidden = dismountHidden;
      this.touchDismountEl.hidden = dismountHidden;
    }
    const dismountLabel = t('hud_mount_btn');
    if (dismountLabel !== this.lastDismountLabel) {
      this.lastDismountLabel = dismountLabel;
      this.touchDismountEl.textContent = dismountLabel;
    }
    if (sim.onFoot && sim.bikeFallen && canMountBike) {
      const promptText = t('prompt_lift_bike');
      if (promptText !== this.lastPrompt) {
        this.lastPrompt = promptText;
        this.roamPromptEl.textContent = promptText;
      }
      this.roamPromptEl.hidden = false;
      this.touchInteractEl.hidden = false;
      return true;
    }
    return false;
  }

  private renderCareerSpeedAndPins(
    sim: FreeRoamSimulation,
    pins: CareerMinimapPin[],
    target: { x: number; z: number; label: string } | null,
    isAlertTarget: boolean,
    dt: number
  ): boolean {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('visible');
    }
    if (this.helpFadeTimer > 0) {
      this.helpFadeTimer -= dt;
      if (this.helpFadeTimer <= 0) this.helpEl.classList.add('fade');
    }

    const r = sim.player;
    const kmh = Math.round(Math.abs(r.speed) * 3.6);
    const speedStr = String(kmh).padStart(2, '0');
    if (speedStr !== this.lastSpeed) {
      this.lastSpeed = speedStr;
      this.speedEl.textContent = speedStr;
    }
    const rpm =
      (r.coasting && r.bikeType !== 'fixie') || Math.abs(r.speed) < 0.3
        ? 0
        : Math.round(
            THREE.MathUtils.clamp(
              (44 + Math.abs(r.speed) * 3.2 + (r.sprinting ? 18 : 0)) *
                (1 - THREE.MathUtils.clamp(sim.pitchSlope, 0, 0.16) * 2.2),
              0,
              130
            )
          );
    const rpmStr = String(rpm).padStart(2, '0');
    if (rpmStr !== this.lastRpm) {
      this.lastRpm = rpmStr;
      this.cadenceEl.textContent = rpmStr;
    }
    this.setStaminaRatio(r.stamina);

    const zoneLabel = localizeFreeRoamZone(sim.currentZone);
    if (zoneLabel !== this.lastDistrict) {
      this.lastDistrict = zoneLabel;
      this.districtEl.textContent = zoneLabel;
    }

    while (this.courierPinDots.length < pins.length) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('stroke', '#0c0e12');
      c.setAttribute('stroke-width', '0.8');
      this.minimapFreeroamEl.appendChild(c);
      this.courierPinDots.push(c);
    }
    for (let i = 0; i < this.courierPinDots.length; i++) {
      const dot = this.courierPinDots[i];
      if (i < pins.length) {
        const [mx, my] = worldToMinimapFreeRoam(pins[i].x, pins[i].z);
        dot.style.display = '';
        dot.setAttribute('cx', mx.toFixed(1));
        dot.setAttribute('cy', my.toFixed(1));
        dot.setAttribute('r', pins[i].kind === 'rival' ? '2.1' : '3.0');
        dot.setAttribute('fill', pins[i].color);
      } else {
        dot.style.display = 'none';
      }
    }

    if (this.freeRoamPlayerMarker) {
      const [mx, my] = worldToMinimapFreeRoam(sim.x, sim.z);
      const deg = ((-sim.yaw + Math.PI) * 180) / Math.PI;
      this.freeRoamPlayerMarker.setAttribute(
        'transform',
        `translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${deg.toFixed(1)})`
      );
    }

    const recoveryActive = this.syncCareerFootRecovery(sim);

    if (target) {
      const dx = target.x - sim.x;
      const dz = target.z - sim.z;
      const dist = Math.round(Math.hypot(dx, dz));
      const targetBearing = Math.atan2(dx, dz);
      const rel = Math.atan2(Math.sin(targetBearing - sim.yaw), Math.cos(targetBearing - sim.yaw));
      const deg = -(rel * 180) / Math.PI;
      this.roamCompassEl.hidden = false;
      this.compassArrowEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      this.compassLabelEl.textContent = target.label;
      this.compassDistEl.textContent = `${dist}M`;
      this.roamCompassEl.className = isAlertTarget ? 'mission' : 'spot';
    } else {
      this.roamCompassEl.hidden = true;
    }

    if (!recoveryActive) {
      this.lastPrompt = '';
      this.roamPromptEl.hidden = true;
      this.touchInteractEl.hidden = true;
    }
    return recoveryActive;
  }

  updateBikeToWork(sim: FreeRoamSimulation, btw: BikeToWorkController, dt: number): void {
    this.renderCareerSpeedAndPins(
      sim,
      btw.getMinimapPins(),
      btw.getCompassTarget(),
      btw.checkpointIdx >= btw.getCurrentRoute().checkpoints.length,
      dt
    );

    const clockText = btw.getClockText();
    if (clockText !== this.lastRank) {
      this.lastRank = clockText;
      this.posRankEl.textContent = clockText;
    }
    const minLeft = btw.getMinutesToDeadline();
    this.posRankEl.classList.toggle('is-urgent', minLeft <= 8);
    this.posDenomEl.textContent = `/ 08:00`;

    const route = btw.getCurrentRoute();
    const cpStr = t('btw_cp_label', {
      n: Math.min(btw.checkpointIdx + 1, route.checkpoints.length),
      total: route.checkpoints.length,
    });
    if (cpStr !== this.lastLap) {
      this.lastLap = cpStr;
      this.lapEl.textContent = cpStr;
    }

    const totalSteps = route.checkpoints.length + 1;
    const doneSteps = btw.checkpointIdx + (btw.arrived ? 1 : 0);
    this.setProgressRatio(doneSteps / totalSteps);

    const neatPct = Math.round(btw.neatness * 100);
    const timerStr = `${neatPct}%`;
    if (timerStr !== this.lastTimer) {
      this.lastTimer = timerStr;
      this.timerEl.textContent = timerStr;
    }
    const gapStr = t('btw_neat_label');
    if (gapStr !== this.lastGap) {
      this.lastGap = gapStr;
      this.gapEl.textContent = gapStr;
    }

    if (this.courierHudBarEl) {
      this.courierHudBarEl.hidden = false;
      this.courierHudBarEl.classList.remove('is-patrol-alert');
      if (this.courierOrderTierEl) {
        this.courierOrderTierEl.textContent = cpStr;
      }
      if (this.courierOrderTitleEl) {
        this.courierOrderTitleEl.textContent = btw.getDestinationTitle();
      }
      if (this.courierStreakBadgeEl) {
        this.courierStreakBadgeEl.textContent = btw.grabbedCoffee ? '☕ +35%' : clockText;
      }
      if (this.courierCondWrapEl && this.courierCondFillEl) {
        this.courierCondWrapEl.hidden = false;
        if (this.courierCondLabelEl) this.courierCondLabelEl.textContent = t('btw_neat_label');
        this.courierCondFillEl.style.width = `${neatPct}%`;
        this.courierCondFillEl.style.backgroundColor =
          neatPct >= 75 ? '#22c55e' : neatPct >= 45 ? '#f59e0b' : '#f43f5e';
      }
    }
  }

  updateKopling(sim: FreeRoamSimulation, kopling: KoplingController, dt: number): void {
    const recoveryActive = this.renderCareerSpeedAndPins(
      sim,
      kopling.getMinimapPins(),
      kopling.getCompassTarget(sim.x, sim.z),
      kopling.patrolAlertActive || kopling.stock <= 0,
      dt
    );

    if (!recoveryActive && !sim.onFoot) {
      let promptText = '';
      let showInteract = false;
      if (kopling.patrolAlertActive) {
        promptText = t('kopling_prompt_patrol', {
          sec: Math.max(1, Math.ceil(kopling.patrolAlertTimer)),
        });
      } else if (kopling.inRestock && kopling.stock < kopling.maxStock) {
        promptText =
          Math.abs(sim.player.speed) < 4.5
            ? t('kopling_prompt_restock', { pct: Math.round(kopling.restockProgress * 100) })
            : t('kopling_prompt_restock_stop');
      } else if (kopling.inHotspot && kopling.stock > 0) {
        if (Math.abs(sim.player.speed) >= 4.5) {
          promptText = t('kopling_prompt_stop');
        } else if (kopling.bellCalledTimer > 0) {
          promptText = t('kopling_prompt_selling', {
            pct: Math.round(kopling.saleProgress * 100),
            left: kopling.inHotspot.demandLeft,
          });
        } else {
          promptText = t('kopling_prompt_ring');
          showInteract = true;
        }
      }
      this.lastPrompt = promptText;
      this.roamPromptEl.textContent = promptText;
      this.roamPromptEl.hidden = !promptText;
      this.touchInteractEl.hidden = !showInteract;
    }

    const secLeft = Math.max(0, kopling.timeLeft);
    const timeMain = `${Math.floor(secLeft / 60)}:${String(Math.floor(secLeft % 60)).padStart(2, '0')}`;
    if (timeMain !== this.lastRank) {
      this.lastRank = timeMain;
      this.posRankEl.textContent = timeMain;
    }
    this.posRankEl.classList.toggle('is-urgent', secLeft <= 20 || kopling.patrolAlertActive);
    this.posDenomEl.textContent = `· ${kopling.cupsSold} ${t('kopling_cup_unit')}`;

    const lapStr = `${kopling.cupsSold} ${t('kopling_cup_unit')}`;
    if (lapStr !== this.lastLap) {
      this.lastLap = lapStr;
      this.lapEl.textContent = lapStr;
    }

    this.setProgressRatio(secLeft / 180);

    const revStr = `${kopling.revenue} ${t('kopling_rev_unit')}`;
    if (revStr !== this.lastTimer) {
      this.lastTimer = revStr;
      this.timerEl.textContent = revStr;
    }
    const streakStr = t('courier_streak', { n: kopling.streak });
    if (streakStr !== this.lastGap) {
      this.lastGap = streakStr;
      this.gapEl.textContent = streakStr;
    }

    if (this.courierHudBarEl) {
      this.courierHudBarEl.hidden = false;
      this.courierHudBarEl.classList.toggle('is-patrol-alert', kopling.patrolAlertActive);
      if (this.courierOrderTierEl) {
        this.courierOrderTierEl.textContent = `${kopling.stock}/${kopling.maxStock}`;
      }
      if (this.courierOrderTitleEl) {
        if (kopling.patrolAlertActive) {
          this.courierOrderTitleEl.textContent = t('kopling_patrol_alert', {
            sec: Math.max(1, Math.ceil(kopling.patrolAlertTimer)),
          });
        } else if (kopling.restockProgress > 0.02) {
          this.courierOrderTitleEl.textContent = t('kopling_status_restock', {
            pct: Math.round(kopling.restockProgress * 100),
          });
        } else if (kopling.stock <= 0) {
          this.courierOrderTitleEl.textContent = t('kopling_status_empty');
        } else if (kopling.inHotspot && kopling.bellCalledTimer > 0) {
          this.courierOrderTitleEl.textContent = t('kopling_status_selling', {
            pct: Math.round(kopling.saleProgress * 100),
          });
        } else if (kopling.inHotspot) {
          this.courierOrderTitleEl.textContent = t('kopling_status_ring');
        } else {
          this.courierOrderTitleEl.textContent = t('kopling_status_seek');
        }
      }
      if (this.courierStreakBadgeEl) {
        this.courierStreakBadgeEl.textContent = streakStr;
      }
      if (this.courierCondWrapEl && this.courierCondFillEl) {
        this.courierCondWrapEl.hidden = false;
        if (this.courierCondLabelEl) this.courierCondLabelEl.textContent = t('kopling_stock_label');
        const pct = Math.round((kopling.stock / kopling.maxStock) * 100);
        this.courierCondFillEl.style.width = `${pct}%`;
        this.courierCondFillEl.style.backgroundColor =
          pct >= 50 ? '#22c55e' : pct >= 20 ? '#f59e0b' : '#f43f5e';
      }
    }
  }

  updateCourier(sim: FreeRoamSimulation, courier: CourierRushController, dt: number): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('visible');
    }
    if (this.helpFadeTimer > 0) {
      this.helpFadeTimer -= dt;
      if (this.helpFadeTimer <= 0) this.helpEl.classList.add('fade');
    }

    const r = sim.player;
    const kmh = Math.round(Math.abs(r.speed) * 3.6);
    const speedStr = String(kmh).padStart(2, '0');
    if (speedStr !== this.lastSpeed) {
      this.lastSpeed = speedStr;
      this.speedEl.textContent = speedStr;
    }
    const rpm =
      (r.coasting && r.bikeType !== 'fixie') || Math.abs(r.speed) < 0.3
        ? 0
        : Math.round(
            THREE.MathUtils.clamp(
              (44 + Math.abs(r.speed) * 3.2 + (r.sprinting ? 18 : 0)) *
                (1 - THREE.MathUtils.clamp(sim.pitchSlope, 0, 0.16) * 2.2),
              0,
              130
            )
          );
    const rpmStr = String(rpm).padStart(2, '0');
    if (rpmStr !== this.lastRpm) {
      this.lastRpm = rpmStr;
      this.cadenceEl.textContent = rpmStr;
    }
    this.setStaminaRatio(r.stamina);

    const secLeft = Math.max(0, courier.timeLeft);
    const timeMain = `${Math.floor(secLeft / 60)}:${String(Math.floor(secLeft % 60)).padStart(2, '0')}`;
    if (timeMain !== this.lastRank) {
      this.lastRank = timeMain;
      this.posRankEl.textContent = timeMain;
    }
    this.posRankEl.classList.toggle('is-urgent', secLeft <= 15);
    this.posDenomEl.textContent = `· ${courier.deliveries} ${t('courier_del_unit')}`;

    const lapStr = t('courier_shift_label', { deliveries: courier.deliveries });
    if (lapStr !== this.lastLap) {
      this.lastLap = lapStr;
      this.lapEl.textContent = lapStr;
    }

    const zoneLabel = localizeFreeRoamZone(sim.currentZone);
    if (zoneLabel !== this.lastDistrict) {
      this.lastDistrict = zoneLabel;
      this.districtEl.textContent = zoneLabel;
    }

    this.setProgressRatio(secLeft / 90);

    const scoreStr = `${courier.score} ${t('courier_pts_unit')}`;
    if (scoreStr !== this.lastTimer) {
      this.lastTimer = scoreStr;
      this.timerEl.textContent = scoreStr;
    }
    const gapStr = t('courier_streak', { n: courier.streak });
    if (gapStr !== this.lastGap) {
      this.lastGap = gapStr;
      this.gapEl.textContent = gapStr;
    }

    if (this.courierHudBarEl) {
      this.courierHudBarEl.hidden = false;
      if (this.courierStreakBadgeEl) {
        this.courierStreakBadgeEl.textContent = t('courier_streak', { n: courier.streak });
      }
      if (courier.activeOrder) {
        const o = courier.activeOrder;
        if (this.courierOrderTierEl) {
          this.courierOrderTierEl.textContent = t(`courier_tier_${o.tier}` as Parameters<typeof t>[0]);
        }
        if (this.courierOrderTitleEl) {
          this.courierOrderTitleEl.textContent = t('courier_dropoff_prompt', {
            target: t(o.dropoffKey as Parameters<typeof t>[0]),
          });
        }
        if (this.courierCondWrapEl && this.courierCondFillEl) {
          this.courierCondWrapEl.hidden = false;
          const pct = Math.round(o.condition * 100);
          this.courierCondFillEl.style.width = `${pct}%`;
          this.courierCondFillEl.style.backgroundColor =
            pct >= 70 ? '#22c55e' : pct >= 40 ? '#f59e0b' : '#f43f5e';
        }
      } else {
        if (this.courierOrderTierEl) {
          this.courierOrderTierEl.textContent = t('courier_pickup_badge');
        }
        if (this.courierOrderTitleEl) {
          this.courierOrderTitleEl.textContent = t('courier_seeking_sub');
        }
        if (this.courierCondWrapEl) {
          this.courierCondWrapEl.hidden = true;
        }
      }
    }

    const pins = courier.getMinimapPins();
    while (this.courierPinDots.length < pins.length) {
      const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('stroke', '#0c0e12');
      c.setAttribute('stroke-width', '0.8');
      this.minimapFreeroamEl.appendChild(c);
      this.courierPinDots.push(c);
    }
    for (let i = 0; i < this.courierPinDots.length; i++) {
      const dot = this.courierPinDots[i];
      if (i < pins.length) {
        const [mx, my] = worldToMinimapFreeRoam(pins[i].x, pins[i].z);
        dot.style.display = '';
        dot.setAttribute('cx', mx.toFixed(1));
        dot.setAttribute('cy', my.toFixed(1));
        dot.setAttribute('r', pins[i].kind === 'rival' ? '2.1' : '3.0');
        dot.setAttribute('fill', pins[i].color);
      } else {
        dot.style.display = 'none';
      }
    }

    if (this.freeRoamPlayerMarker) {
      const [mx, my] = worldToMinimapFreeRoam(sim.x, sim.z);
      const deg = ((-sim.yaw + Math.PI) * 180) / Math.PI;
      this.freeRoamPlayerMarker.setAttribute(
        'transform',
        `translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${deg.toFixed(1)})`
      );
    }

    const recoveryActive = this.syncCareerFootRecovery(sim);

    const compass = courier.getCompassTarget(sim.x, sim.z, sim.yaw);
    if (compass) {
      this.roamCompassEl.hidden = false;
      this.compassArrowEl.style.transform = `rotate(${compass.deg.toFixed(1)}deg)`;
      this.compassLabelEl.textContent = compass.label;
      this.compassDistEl.textContent = `${compass.dist}M`;
      this.roamCompassEl.className = compass.isDropoff ? 'mission' : 'spot';
    } else {
      this.roamCompassEl.hidden = true;
    }

    if (!recoveryActive) {
      this.lastPrompt = '';
      this.roamPromptEl.hidden = true;
      this.touchInteractEl.hidden = true;
    }
  }

  updateFreeRoam(
    sim: FreeRoamSimulation,
    world: FreeRoamWorld,
    dt: number,
    onlineDuel?: { targetName: string; targetX: number; targetZ: number; elapsedSec: number } | null,
    randomEvents?: FreeRoamEventManager | null
  ): void {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('visible');
    }
    if (this.helpFadeTimer > 0) {
      this.helpFadeTimer -= dt;
      if (this.helpFadeTimer <= 0) this.helpEl.classList.add('fade');
    }

    const r = sim.player;
    const kmh = Math.round(Math.abs(r.speed) * 3.6);
    const speedStr = String(kmh).padStart(2, '0');
    if (speedStr !== this.lastSpeed) {
      this.lastSpeed = speedStr;
      this.speedEl.textContent = speedStr;
    }
    const rpm =
      sim.onFoot || sim.activeBoat || (r.coasting && r.bikeType !== 'fixie') || Math.abs(r.speed) < 0.3
        ? 0
        : Math.round(
            THREE.MathUtils.clamp(
              (44 + Math.abs(r.speed) * 3.2 + (r.sprinting ? 18 : 0)) *
                (1 - THREE.MathUtils.clamp(sim.pitchSlope, 0, 0.16) * 2.2),
              0,
              130
            )
          );
    const rpmStr = String(rpm).padStart(2, '0');
    if (rpmStr !== this.lastRpm) {
      this.lastRpm = rpmStr;
      this.cadenceEl.textContent = rpmStr;
    }
    this.setStaminaRatio(r.stamina);

    const lapStr = t('hud_freeroam_dist', { km: sim.stats.distanceKm.toFixed(2) });
    if (lapStr !== this.lastLap) {
      this.lastLap = lapStr;
      this.lapEl.textContent = lapStr;
    }

    const zoneLabel = localizeFreeRoamZone(sim.currentZone);
    if (zoneLabel !== this.lastDistrict) {
      this.lastDistrict = zoneLabel;
      this.districtEl.textContent = zoneLabel;
    }

    const timerStr = formatTime(sim.elapsedTime);
    if (timerStr !== this.lastTimer) {
      this.lastTimer = timerStr;
      this.timerEl.textContent = timerStr;
    }

    const bikeDist = sim.getDistanceToBike();
    const canMountBike = sim.onFoot && !sim.activeBoat && bikeDist <= 4.4 && sim.onFlyover === sim.bikeOnFlyover;
    let gapStr = '';
    if (sim.activeBoat) {
      gapStr =
        sim.activeBoat === 'banana'
          ? t('hud_boat_banana')
          : sim.activeBoat === 'kapal'
            ? t('hud_boat_kapal')
            : t('hud_boat_speed');
    } else if (sim.onFoot) {
      gapStr = canMountBike
        ? t('hud_mount_bike')
        : t('hud_on_foot_dist', { dist: Math.round(bikeDist) });
    } else {
      if (sim.currentSurface === 'mud') {
        gapStr =
          r.bikeType === 'mtb'
            ? t('hud_roam_mud_mtb')
            : r.bikeType === 'gravel'
              ? t('hud_roam_mud_gravel')
              : t('hud_roam_mud_slip');
      } else if (sim.currentSurface === 'river') {
        gapStr =
          r.bikeType === 'mtb'
            ? t('hud_roam_river_mtb')
            : r.bikeType === 'gravel'
              ? t('hud_roam_river_gravel')
              : t('hud_roam_river_heavy');
      } else if (sim.currentSurface === 'gravel') {
        gapStr =
          r.bikeType === 'mtb'
            ? t('hud_roam_gravel_mtb')
            : r.bikeType === 'gravel'
              ? t('hud_roam_gravel_stable')
              : t('hud_roam_gravel_tires');
      } else if (Math.abs(sim.pitchSlope) >= 0.035) {
        const pctGrade = Math.round(Math.abs(sim.pitchSlope) * 100);
        gapStr =
          sim.pitchSlope > 0
            ? t('hud_climb', { pct: pctGrade })
            : t('hud_descent', { pct: pctGrade });
      } else {
        gapStr = t('hud_freeroam_free');
      }
    }
    if (gapStr !== this.lastGap) {
      this.lastGap = gapStr;
      this.gapEl.textContent = gapStr;
    }

    if (this.freeRoamBikeMarker) {
      if (sim.onFoot || sim.activeBoat) {
        this.freeRoamBikeMarker.removeAttribute('hidden');
        const [bx, bz] = worldToMinimapFreeRoam(sim.bikeX, sim.bikeZ);
        this.freeRoamBikeMarker.setAttribute('cx', bx.toFixed(1));
        this.freeRoamBikeMarker.setAttribute('cy', bz.toFixed(1));
      } else {
        this.freeRoamBikeMarker.setAttribute('hidden', '');
      }
    }

    if (this.freeRoamPlayerMarker) {
      const [mx, my] = worldToMinimapFreeRoam(sim.x, sim.z);
      const deg = ((-sim.yaw + Math.PI) * 180) / Math.PI;
      this.freeRoamPlayerMarker.setAttribute(
        'transform',
        `translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${deg.toFixed(1)})`
      );
    }

    // Compass Arrow (Online Duel overrides normal compass target; active Random Event takes priority over idle targets)
    const evCompass = !onlineDuel && !sim.activeClubRace ? randomEvents?.getCompassTarget(sim) ?? null : null;
    if (onlineDuel) {
      const dx = onlineDuel.targetX - sim.x;
      const dz = onlineDuel.targetZ - sim.z;
      const dist = Math.round(Math.hypot(dx, dz));
      const dotF = dx * Math.sin(sim.yaw) + dz * Math.cos(sim.yaw);
      const dotR = dx * -Math.cos(sim.yaw) + dz * Math.sin(sim.yaw);
      const deg = (Math.atan2(dotR, dotF) * 180) / Math.PI;
      this.roamCompassEl.hidden = false;
      this.compassArrowEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      this.compassLabelEl.textContent = onlineDuel.targetName;
      this.compassDistEl.textContent = `${dist}M`;
      this.roamCompassEl.className = 'club_race';
      this.lastCompassKind = '';
    } else if (evCompass) {
      const dx = evCompass.x - sim.x;
      const dz = evCompass.z - sim.z;
      const dist = Math.round(Math.hypot(dx, dz));
      const dotF = dx * Math.sin(sim.yaw) + dz * Math.cos(sim.yaw);
      const dotR = dx * -Math.cos(sim.yaw) + dz * Math.sin(sim.yaw);
      const deg = (Math.atan2(dotR, dotF) * 180) / Math.PI;
      this.roamCompassEl.hidden = false;
      this.compassArrowEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      if (evCompass.label !== this.lastCompassLabel) {
        this.lastCompassLabel = evCompass.label;
        this.compassLabelEl.textContent = evCompass.label;
      }
      const distStr = `${dist}M`;
      if (distStr !== this.lastCompassDist) {
        this.lastCompassDist = distStr;
        this.compassDistEl.textContent = distStr;
      }
      const evClass = `random_event theme-${evCompass.theme}`;
      if (evClass !== this.lastCompassKind) {
        this.lastCompassKind = evClass;
        this.roamCompassEl.className = evClass;
      }
    } else {
      const compass = sim.getCompassTarget(world);
      if (compass) {
        this.roamCompassEl.hidden = false;
        this.compassArrowEl.style.transform = `rotate(${compass.deg.toFixed(1)}deg)`;
        if (compass.label !== this.lastCompassLabel) {
          this.lastCompassLabel = compass.label;
          this.compassLabelEl.textContent = compass.label;
        }
        const distStr = `${compass.dist}M`;
        if (distStr !== this.lastCompassDist) {
          this.lastCompassDist = distStr;
          this.compassDistEl.textContent = distStr;
        }
        if (compass.kind !== this.lastCompassKind) {
          this.lastCompassKind = compass.kind;
          this.roamCompassEl.className = compass.kind;
        }
      } else {
        this.roamCompassEl.hidden = true;
      }
    }
    if (this.hudTopCenterEl) {
      this.hudTopCenterEl.hidden = this.roamCompassEl.hidden;
    }

    // Active Club Race Minimap Route & Rivals
    if (sim.activeClubRace && this.clubRaceRouteEl && this.clubRaceDotsGroup) {
      const race = sim.activeClubRace;
      if (this.clubRaceRouteEl.hasAttribute('hidden')) {
        const pts = race.waypoints
          .concat([race.waypoints[0]])
          .map((p) => {
            const [mx, my] = worldToMinimapFreeRoam(p.x, p.z);
            return `${mx.toFixed(1)},${my.toFixed(1)}`;
          })
          .join(' ');
        this.clubRaceRouteEl.setAttribute('points', pts);
        this.clubRaceRouteEl.removeAttribute('hidden');
      }
      while (this.clubRaceDots.length < race.aiRacers.length) {
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('r', '2.1');
        c.setAttribute('fill', '#38bdf8');
        this.clubRaceDotsGroup.appendChild(c);
        this.clubRaceDots.push(c);
      }
      for (let i = 0; i < this.clubRaceDots.length; i++) {
        const dot = this.clubRaceDots[i];
        const ai = race.aiRacers[i];
        if (!ai) {
          dot.setAttribute('hidden', '');
          continue;
        }
        dot.removeAttribute('hidden');
        dot.setAttribute('fill', ai.isLeader ? '#facc15' : '#38bdf8');
        const wrappedS = ((ai.s % race.curveLen) + race.curveLen) % race.curveLen;
        const pos = race.curve.getPointAt(wrappedS / race.curveLen);
        const [mx, my] = worldToMinimapFreeRoam(pos.x, pos.z);
        dot.setAttribute('cx', mx.toFixed(1));
        dot.setAttribute('cy', my.toFixed(1));
      }
    } else {
      if (this.clubRaceRouteEl && !this.clubRaceRouteEl.hasAttribute('hidden')) {
        this.clubRaceRouteEl.setAttribute('hidden', '');
      }
      for (const dot of this.clubRaceDots) {
        dot.setAttribute('hidden', '');
      }
    }

    // Active Random Event Minimap Pins
    if (this.freeRoamEventPinsGroup) {
      const evPins = randomEvents?.getMinimapPins() ?? [];
      while (this.freeRoamEventPinEls.length < evPins.length) {
        const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        c.setAttribute('r', '2.9');
        c.setAttribute('stroke', '#ffffff');
        c.setAttribute('stroke-width', '0.9');
        c.setAttribute('class', 'event-minimap-pin');
        this.freeRoamEventPinsGroup.appendChild(c);
        this.freeRoamEventPinEls.push(c);
      }
      for (let i = 0; i < this.freeRoamEventPinEls.length; i++) {
        const el = this.freeRoamEventPinEls[i];
        const pin = evPins[i];
        if (!pin) {
          el.setAttribute('hidden', '');
          continue;
        }
        el.removeAttribute('hidden');
        const [mx, my] = worldToMinimapFreeRoam(pin.x, pin.z);
        el.setAttribute('cx', mx.toFixed(1));
        el.setAttribute('cy', my.toFixed(1));
        el.setAttribute('fill', pin.color);
      }
    }

    // Active Club Race, Online Duel, Random Event, Segment, or Mini-Mission Banner
    const evHud = !sim.activeClubRace && !onlineDuel ? randomEvents?.getHudState() ?? null : null;
    if (sim.activeClubRace) {
      const cr = sim.activeClubRace;
      this.challengeBannerEl.hidden = false;
      this.challengeBannerEl.removeAttribute('data-theme');
      this.challengeTitleEl.textContent = t(cr.kind === 'bekasi_loop' ? 'club_bekasi_short' : 'club_gravel_short');
      this.challengeTimerEl.textContent = formatTime(cr.elapsedSec);
      this.challengeMetaEl.textContent = t('hud_club_race_meta', {
        lap: Math.min(cr.totalLaps, cr.lap),
        total: cr.totalLaps,
        rank: cr.playerRank,
        count: cr.totalRacers,
      });
    } else if (onlineDuel) {
      this.challengeBannerEl.hidden = false;
      this.challengeBannerEl.removeAttribute('data-theme');
      this.challengeTitleEl.textContent = t('mp_duel_btn');
      this.challengeTimerEl.textContent = `${onlineDuel.elapsedSec.toFixed(1)}S`;
      this.challengeMetaEl.textContent = t('hud_duel_meta', { target: onlineDuel.targetName });
    } else if (evHud) {
      this.challengeBannerEl.hidden = false;
      this.challengeBannerEl.dataset.theme = evHud.kind;
      this.challengeTitleEl.textContent = evHud.title;
      this.challengeTimerEl.textContent = formatTime(Math.max(0, evHud.timerSec));
      this.challengeMetaEl.textContent = evHud.meta;
    } else if (sim.activeMission) {
      const locM = localizeMission(sim.activeMission.id);
      this.challengeBannerEl.hidden = false;
      this.challengeBannerEl.removeAttribute('data-theme');
      this.challengeTitleEl.textContent = locM.title.toUpperCase();
      this.challengeTimerEl.textContent = `${Math.max(0, sim.missionTimer).toFixed(1)}S`;
      this.challengeMetaEl.textContent =
        sim.activeMission.kind === 'ramps'
          ? t('hud_ramp_prog', { cur: sim.missionProgress, target: sim.activeMission.targetCount })
          : sim.activeMission.kind === 'nearmiss'
            ? t('hud_nearmiss_prog', { cur: sim.missionProgress, target: sim.activeMission.targetCount })
            : locM.desc.toUpperCase();
    } else if (sim.activeSegment) {
      this.challengeBannerEl.hidden = false;
      this.challengeBannerEl.removeAttribute('data-theme');
      this.challengeTitleEl.textContent = localizeSegmentName(sim.activeSegment.id).toUpperCase();
      this.challengeTimerEl.textContent = `${sim.segmentTimer.toFixed(1)}S`;
      this.challengeMetaEl.textContent = t('hud_gold', { sec: sim.activeSegment.goldSec });
    } else {
      this.challengeBannerEl.hidden = true;
      this.challengeBannerEl.removeAttribute('data-theme');
    }

    // Trick / Near-Miss Combo Badge
    if (sim.comboCount > 0) {
      this.roamComboEl.hidden = false;
      this.comboCountEl.textContent = `${sim.comboCount}×`;
      this.comboLabelEl.textContent = sim.comboLabel.toUpperCase();
    } else {
      this.roamComboEl.hidden = true;
    }

    // Interaction Prompt & Mobile Action Button
    const evPrompt = randomEvents?.getActivePrompt(sim, world) ?? null;
    const basePrompt = sim.getActivePrompt(world);
    const filteredBasePrompt =
      randomEvents?.isCommitted() &&
      basePrompt &&
      (basePrompt.kind === 'club_race' || basePrompt.kind === 'mission')
        ? null
        : basePrompt;
    const prompt =
      sim.onFoot && sim.bikeFallen && basePrompt?.kind === 'lift_bike'
        ? basePrompt
        : evPrompt ?? filteredBasePrompt;
    const promptText = prompt ? prompt.text : '';
    if (promptText !== this.lastPrompt) {
      this.lastPrompt = promptText;
      this.roamPromptEl.textContent = promptText;
      this.roamPromptEl.hidden = !prompt;
      this.touchInteractEl.hidden = !prompt;
    }

    // Mobile Dismount / Mount Button: show TURUN on bike or boat, NAIK only when near parked bike
    const nextCtrl: 'bike' | 'foot' | 'boat' = sim.activeBoat ? 'boat' : sim.onFoot ? 'foot' : 'bike';
    if (nextCtrl !== this.currentControlState) {
      this.setControlState(nextCtrl);
    }
    const showDismount = Boolean(sim.activeBoat) || !sim.onFoot || canMountBike;
    const dismountHidden = !showDismount;
    if (dismountHidden !== this.lastDismountHidden) {
      this.lastDismountHidden = dismountHidden;
      this.touchDismountEl.hidden = dismountHidden;
    }
    const dismountLabel = sim.activeBoat || !sim.onFoot ? t('hud_dismount_btn') : t('hud_mount_btn');
    if (dismountLabel !== this.lastDismountLabel) {
      this.lastDismountLabel = dismountLabel;
      this.touchDismountEl.textContent = dismountLabel;
    }
  }

  initDownhillMinimap(track: DownhillTrack, racers: RacerState[]): void {
    const svgNS = 'http://www.w3.org/2000/svg';
    this.minimapDownhillEl.innerHTML = '';
    this.downhillDots.length = 0;

    const poly = document.createElementNS(svgNS, 'polyline');
    poly.setAttribute('points', track.minimapPoints.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' '));
    poly.setAttribute('fill', 'none');
    poly.setAttribute('stroke', 'rgba(245, 158, 11, 0.72)');
    poly.setAttribute('stroke-width', '3.0');
    poly.setAttribute('stroke-linecap', 'round');
    poly.setAttribute('stroke-linejoin', 'round');
    this.minimapDownhillEl.appendChild(poly);

    const startPt = track.minimapPoints[0];
    const startDot = document.createElementNS(svgNS, 'circle');
    startDot.setAttribute('cx', startPt[0].toFixed(1));
    startDot.setAttribute('cy', startPt[1].toFixed(1));
    startDot.setAttribute('r', '2.8');
    startDot.setAttribute('fill', '#22c55e');
    this.minimapDownhillEl.appendChild(startDot);

    const endPt = track.minimapPoints[track.minimapPoints.length - 1];
    const endDot = document.createElementNS(svgNS, 'rect');
    endDot.setAttribute('x', (endPt[0] - 2.5).toFixed(1));
    endDot.setAttribute('y', (endPt[1] - 2.5).toFixed(1));
    endDot.setAttribute('width', '5');
    endDot.setAttribute('height', '5');
    endDot.setAttribute('fill', '#ffffff');
    this.minimapDownhillEl.appendChild(endDot);

    for (const r of racers) {
      const c = document.createElementNS(svgNS, 'circle');
      c.setAttribute('r', r.isPlayer ? '4.0' : '2.7');
      c.setAttribute('fill', r.isPlayer ? '#ff4d45' : r.jerseyColor);
      c.setAttribute('stroke', r.isPlayer ? '#ffffff' : '#0b0d12');
      c.setAttribute('stroke-width', r.isPlayer ? '1.3' : '0.8');
      this.minimapDownhillEl.appendChild(c);
      this.downhillDots.push(c);
    }
  }

  updateDownhill(
    racers: RacerState[],
    player: RacerState,
    track: DownhillTrack,
    sim: DownhillSimulation,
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
    const speedStr = String(kmh).padStart(2, '0');
    if (speedStr !== this.lastSpeed) {
      this.lastSpeed = speedStr;
      this.speedEl.textContent = speedStr;
    }
    const rpm =
      player.coasting && player.bikeType !== 'fixie'
        ? 0
        : player.speed < 0.3
          ? 0
          : Math.round(THREE.MathUtils.clamp(44 + player.speed * 3.1 + (player.sprinting ? 18 : 0), 0, 130));
    const rpmStr = String(rpm).padStart(2, '0');
    if (rpmStr !== this.lastRpm) {
      this.lastRpm = rpmStr;
      this.cadenceEl.textContent = rpmStr;
    }
    this.setStaminaRatio(player.stamina);

    const rankStr = ordinal(player.rank);
    if (rankStr !== this.lastRank) {
      this.lastRank = rankStr;
      this.posRankEl.textContent = rankStr;
    }

    const pctGrade = Math.round(sim.currentSlope * 100);
    const elevStr = t('hud_elev', {
      elev: Math.round(sim.currentElevation),
      grade: pctGrade >= 0 ? `+${pctGrade}` : pctGrade,
    });
    if (elevStr !== this.lastLap) {
      this.lastLap = elevStr;
      this.lapEl.textContent = elevStr;
    }

    const sector = track.getSector(player.totalS);
    const sectorLabel = localizeDownhillSectorLabel(sector.id);
    if (sectorLabel !== this.lastDistrict) {
      this.lastDistrict = sectorLabel;
      this.districtEl.textContent = sectorLabel;
    }

    this.setProgressRatio(player.totalS / track.length);

    const timerStr = formatTime(sim.raceTime);
    if (timerStr !== this.lastTimer) {
      this.lastTimer = timerStr;
      this.timerEl.textContent = timerStr;
    }
    if (sim.currentSurface === 'mud') {
      this.gapEl.textContent =
        player.bikeType === 'mtb' || player.bikeType === 'gravel'
          ? t('hud_mud_stable')
          : t('hud_mud_slip');
    } else if (sim.currentSurface === 'rock_garden') {
      this.gapEl.textContent = t('hud_rock_garden');
    } else if (sim.currentSurface === 'stream') {
      this.gapEl.textContent = t('hud_stream');
    } else {
      const leader = racers.reduce((best, r) => (r.totalS > best.totalS ? r : best), racers[0]);
      if (leader.id === player.id) {
        this.gapEl.textContent = t('hud_leading_downhill');
      } else {
        const gapSec = Math.max(0, (leader.totalS - player.totalS) / Math.max(10, player.speed));
        this.gapEl.textContent = t('hud_leader_gap', { sec: gapSec.toFixed(1) });
      }
    }

    if (sim.currentWindSpeedKmh > 0) {
      this.downhillWindEl.hidden = false;
      const windDir = sim.currentWindDir > 0 ? 1 : -1;
      if (windDir !== this.lastWindDir) {
        this.lastWindDir = windDir;
        document.getElementById('wind-icon-wrap')?.replaceChildren(
          createIconSvg(windDir > 0 ? 'ArrowRight' : 'ArrowLeft')
        );
      }
      const windTextEl = document.getElementById('wind-text');
      const windText = t('hud_wind', { speed: sim.currentWindSpeedKmh });
      if (windTextEl) {
        windTextEl.textContent = windText;
      } else {
        this.downhillWindEl.textContent = windText;
      }
    } else {
      this.downhillWindEl.hidden = true;
    }

    if (sim.flowCount >= 2) {
      this.roamComboEl.hidden = false;
      this.comboCountEl.textContent = `${sim.flowCount}×`;
      this.comboLabelEl.textContent = t('hud_flow_suffix', { label: localizeFlowLabel(sim.flowLabel) });
    } else {
      this.roamComboEl.hidden = true;
    }

    for (let i = 0; i < racers.length; i++) {
      const r = racers[i];
      const dot = this.downhillDots[i];
      if (!dot) continue;
      track.samplePose(r.totalS, r.lat, this.tmpDownhillSample);
      const [mx, my] = track.worldToMinimap(this.tmpDownhillSample.pos);
      dot.setAttribute('cx', mx.toFixed(1));
      dot.setAttribute('cy', my.toFixed(1));
    }
  }

  showDownhillPauseModal(_player: RacerState, _sim: DownhillSimulation): void {
    this.modalEl.classList.remove('is-paused');
    this.modalEl.hidden = true;
    this.pauseRestartBtnEl.hidden = false;
    this.syncPauseFullMap();
    this.pauseMenuEl.hidden = false;
  }

  showDownhillFinishModal(
    racers: RacerState[],
    player: RacerState,
    sim: DownhillSimulation,
    bestTime: number | null,
    isNewPb: boolean
  ): void {
    this.modalEl.classList.remove('is-paused');
    const medal = sim.stats.medal;
    const medalLabel =
      medal === 'gold'
        ? t('medal_gold')
        : medal === 'silver'
          ? t('medal_silver')
          : medal === 'bronze'
            ? t('medal_bronze')
            : t('medal_none');
    this.modalHeadingEl.textContent =
      player.rank <= 3
        ? t('finish_dh_podium', { rank: player.rank })
        : t('finish_dh_rank', { rank: player.rank });
    const pbStr = isNewPb
      ? t('finish_dh_new_pb')
      : bestTime
        ? t('finish_dh_pb', { time: formatTime(bestTime) })
        : '';
    this.modalSubEl.textContent = t('finish_dh_sub', {
      medal: medalLabel,
      time: formatTime(player.finishTime),
      pb: pbStr,
    });
    this.btnResumeEl.hidden = true;
    this.btnFinishRoamEl.hidden = true;
    if (this.btnPauseControlsEl) this.btnPauseControlsEl.hidden = true;
    this.btnRestartEl.hidden = false;
    this.btnRestartEl.textContent = t('finish_dh_again');
    this.btnModeEl.hidden = true;

    const bikeLabel = localizeBikeLabel(sim.stats.bikeType).toUpperCase();
    this.stravaCardEl.innerHTML = `
      <div class="strava-head">
        <span>${t('card_dh_head', { bike: bikeLabel })}</span>
        <span><span class="strava-badge">${medalLabel}</span>${this.renderDiffPill()}</span>
      </div>
      <div class="strava-grid">
        <div class="strava-stat"><small>${t('stat_drop_dist')}</small><strong>-300M / ${sim.stats.distanceKm.toFixed(2)}km</strong></div>
        <div class="strava-stat"><small>${t('stat_avg_max')}</small><strong>${sim.stats.avgSpeedKmh.toFixed(0)} / ${sim.stats.maxSpeedKmh.toFixed(0)} km/h</strong></div>
        <div class="strava-stat"><small>${t('stat_airtime')}</small><strong>${sim.stats.totalAirtimeSec.toFixed(1)}s</strong></div>
        <div class="strava-stat"><small>${t('stat_clean_land')}</small><strong>${sim.stats.cleanLandings}×</strong></div>
        <div class="strava-stat"><small>${t('stat_obs_photo')}</small><strong>${sim.stats.obstaclesCleared}× / ${sim.stats.photosTaken}×</strong></div>
        <div class="strava-stat"><small>${t('stat_flow_best')}</small><strong>${sim.stats.flowBest}×</strong></div>
      </div>`;
    this.stravaCardEl.hidden = false;

    const sorted = [...racers].sort((a, b) => a.rank - b.rank);
    const leaderDist = sorted[0].totalS;
    this.leaderboardEl.innerHTML = sorted
      .map((r) => {
        const timeStr = r.finished
          ? formatTime(r.finishTime)
          : `+${((leaderDist - r.totalS) / 16).toFixed(1)}s`;
        const displayName = r.isPlayer ? t('player_you') : r.name;
        return `<div class="lb-row ${r.isPlayer ? 'player' : ''}">
          <div class="lb-left">
            <strong>${ordinal(r.rank)}</strong>
            <span class="lb-dot" style="background:${r.jerseyColor}"></span>
            <span>${displayName}</span>
          </div>
          <span>${timeStr}</span>
        </div>`;
      })
      .join('');
    this.leaderboardEl.hidden = false;
    this.modalEl.hidden = false;
  }
}
