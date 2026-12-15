import * as THREE from 'three';

export type GamePhase = 'title' | 'countdown' | 'racing' | 'paused' | 'finished';
export type CameraMode = 'chase' | 'low' | 'helmet';
export type WeatherMode = 'cerah' | 'gerimis';

export interface DistrictInfo {
  id: number;
  label: string;
  title: string;
  startRatio: number;
}

export interface TrackSample {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  slope: number;
}

export interface BoostPad {
  s: number;
  lat: number;
  width: number;
  length: number;
}

export interface RoadHazard {
  s: number;
  lat: number;
  radius: number;
  hitCooldown: number;
  closeCallCooldown: number;
}

export interface SpeedBump {
  s: number;
  length: number;
  hitCooldown: number;
  clearCooldown: number;
}

export interface TrackShortcut {
  id: number;
  name: string;
  entryS: number;
  exitS: number;
  curve: THREE.CatmullRomCurve3;
  length: number;
  halfWidth: number;
  minimapPoints: Array<[number, number]>;
}

export interface RacerState {
  id: number;
  name: string;
  isPlayer: boolean;
  jerseyColor: string;
  accentColor: string;
  totalS: number;
  lat: number;
  latVel: number;
  steerAngle: number;
  speed: number;
  stamina: number;
  lean: number;
  sprinting: boolean;
  coasting: boolean;
  drafting: boolean;
  draftTargetId: number;
  boostTimer: number;
  wobbleTimer: number;
  pedalPhase: number;
  wheelAngle: number;
  hopY: number;
  hopVel: number;
  hopPitch: number;
  hopCooldown: number;
  shortcutId: number;
  shortcutS: number;
  shortcutLat: number;
  surfaceY: number;
  bellCooldown: number;
  finished: boolean;
  finishTime: number;
  targetLat: number;
  aiBasePace: number;
  aiLaneTimer: number;
  aiSkill: number;
  rank: number;
}

export interface TrafficVehicle {
  id: number;
  kind: 'moto' | 'car';
  variant: 'ojol' | 'matic' | 'mpv' | 'taxi' | 'angkot' | 'cfd_bike';
  s: number;
  lat: number;
  targetLat: number;
  speed: number;
  baseSpeed: number;
  halfLength: number;
  halfWidth: number;
  wheelAngle: number;
  hitCooldown: number;
  closeCallCooldown: number;
  color: string;
  ngetem: boolean;
  ngetemTimer: number;
  dodgeOffset: number;
  dodgeTimer: number;
}

export interface SaveData {
  bestTime: number | null;
  bestRank: number | null;
  racesWon: number;
}
