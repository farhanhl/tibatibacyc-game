import * as THREE from 'three';

export type GameMode =
  | 'race'
  | 'freeroam'
  | 'downhill'
  | 'courier'
  | 'coastal_gravel'
  | 'bike_to_work'
  | 'kopling';
export type CoastalSurface = 'asphalt' | 'wood_pier' | 'gravel' | 'sand' | 'mud_water';
export type DownhillSurface =
  | 'hardpack'
  | 'loose_dirt'
  | 'mud'
  | 'stream'
  | 'rock_garden'
  | 'wood_ramp'
  | 'wood_bridge';
export type DownhillMedal = 'gold' | 'silver' | 'bronze' | null;
export type GamePhase = 'title' | 'garage' | 'shop_garage' | 'countdown' | 'racing' | 'paused' | 'finished';
export type CameraMode = 'chase' | 'low' | 'helmet';
export type WeatherMode = 'cerah' | 'gerimis';
export type TimeOfDay = 'pagi' | 'siang' | 'sore' | 'malam';
export type QualityPreset = 'ringan' | 'standar' | 'tinggi';
export type CareerDifficulty = 'easy' | 'medium' | 'high';
export type Language = 'en' | 'id';
export type BikeType = 'roadbike' | 'fixie' | 'seli' | 'gravel' | 'mtb' | 'commuter' | 'kopling';
export type BikeLiveryId =
  | 'default'
  | 'merah_putih'
  | 'stealth_carbon'
  | 'bekasi_gold'
  | 'neon_mint'
  | 'sunset_coral';
export type BellStyleId = 'classic' | 'double_ding' | 'mini_telolet';
export type HelmetId = 'standard' | 'chill' | 'aero' | 'supreme';
export type HelmetColorId = 'white' | 'black' | 'gray' | 'red' | 'blue' | 'pink' | 'gold' | 'mint';
export type CyclistId =
  | 'cyclist-1'
  | 'cyclist-2'
  | 'cyclist-3'
  | 'cyclist-4'
  | 'cyclist-female-1'
  | 'cyclist-female-2'
  | 'cyclist-female-3'
  | 'cyclist-female-4';

export interface RaceStats {
  distanceKm: number;
  avgSpeedKmh: number;
  maxSpeedKmh: number;
  bunnyhops: number;
  nearMisses: number;
  shortcutsUsed: number;
  photosTaken: number;
  wheelieSeconds: number;
  bikeType: BikeType;
  spotsFound?: number;
  totalSpots?: number;
  segmentsCleared?: number;
  missionsDone?: number;
  comboBest?: number;
  elevationDropM?: number;
  totalAirtimeSec?: number;
  cleanLandings?: number;
  obstaclesCleared?: number;
  flowBest?: number;
  medal?: DownhillMedal;
  difficulty?: CareerDifficulty;
}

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

export interface DownhillSample extends TrackSample {
  bankAngle: number;
  halfWidth: number;
  surface: DownhillSurface;
  curvature: number;
  sectorId: number;
  elevation: number;
}

export interface CoastalSample extends TrackSample {
  bankAngle: number;
  halfWidth: number;
  surface: CoastalSurface;
  sectorId: number;
  elevation: number;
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
  isAnomaly?: boolean;
  isAnomalyVest?: boolean;
  bikeType: BikeType;
  cyclistId?: CyclistId;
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
  wheelieAngle: number;
  wheelieHoldTimer: number;
  skidAngle: number;
  skidding: boolean;
  slipTimer?: number;
  slipDir?: 1 | -1;
  celebrating: boolean;
  finished: boolean;
  finishTime: number;
  targetLat: number;
  aiBasePace: number;
  aiPaceTarget?: number;
  aiPaceTimer?: number;
  aiLaneTimer: number;
  aiSkill: number;
  aiPersonality?: 'sprinter' | 'climber' | 'lurker';
  draftMeter?: number;
  whipAngle?: number;
  rank: number;
}

export interface TrafficVehicle {
  id: number;
  kind: 'moto' | 'car';
  variant: 'ojol' | 'matic' | 'mpv' | 'taxi' | 'angkot' | 'cfd_bike' | 'emak';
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
  downhillBestTime?: number | null;
  downhillBestSplits?: number[];
  downhillMedal?: DownhillMedal;
  courierBestDeliveries?: number;
  courierBestScore?: number;
  courierMedal?: DownhillMedal;
  gravelBestTime?: number | null;
  gravelBestRank?: number | null;
  gravelWins?: number;
  btwBestTime?: number | null;
  btwBestScore?: number;
  btwMedal?: DownhillMedal;
  koplingBestCups?: number;
  koplingBestRevenue?: number;
  koplingMedal?: DownhillMedal;
}

export type UserRole = 'player' | 'super_admin';
export type AccountStatus = 'active' | 'banned';
export type ActivityMode = GameMode | 'menu' | 'shop_garage';
export type LeaderboardMode =
  | 'race'
  | 'downhill'
  | 'courier'
  | 'coastal_gravel'
  | 'bike_to_work'
  | 'kopling';

export interface UserStatsDoc extends SaveData {
  totalDistanceKm: number;
  totalCoinsEarned: number;
}

export interface UserProgressionDoc {
  coins: number;
  unlockedBikes: BikeType[];
  selectedBike: BikeType;
  unlockedCyclists: CyclistId[];
  selectedCyclist: CyclistId;
  unlockedLiveries: BikeLiveryId[];
  selectedLivery: BikeLiveryId;
  unlockedBells: BellStyleId[];
  selectedBell: BellStyleId;
  unlockedHelmets: HelmetId[];
  selectedHelmet: HelmetId;
  unlockedHelmetColors: HelmetColorId[];
  selectedHelmetColor: HelmetColorId;
  showHelmet: boolean;
}

export interface UserAccountDoc {
  uid: string;
  username: string;
  usernameLower: string;
  email?: string | null;
  role: UserRole;
  status: AccountStatus;
  authMethod?: 'password' | 'email_link' | 'google';
  banReason: string | null;
  bannedAt: unknown | null;
  bannedBy: string | null;
  createdAt: unknown;
  lastLoginAt: unknown;
  lastSeenAt: unknown;
  isOnline: boolean;
  currentMode: ActivityMode;
  totalPlaySeconds: number;
  totalMatches: number;
  sessionCount: number;
  deviceType: 'desktop' | 'mobile';
  preferredLang: Language;
  suspiciousFlagsCount: number;
  migratedFromLocal?: boolean;
  progression: UserProgressionDoc;
  stats: UserStatsDoc;
}

export interface MatchLogDoc {
  id?: string;
  uid: string;
  username: string;
  mode: GameMode;
  bike: BikeType;
  difficulty?: CareerDifficulty;
  rank: number | null;
  laps: number | null;
  finishTime: number | null;
  score: number | null;
  deliveries: number | null;
  medal: DownhillMedal | null;
  coinsEarned: number;
  distanceKm: number;
  deviceType: 'desktop' | 'mobile';
  suspiciousFlag: string | null;
  createdAt: unknown;
}

export interface LeaderboardEntryDoc {
  uid: string;
  username: string;
  bike: BikeType;
  bestTime: number | null;
  bestScore: number | null;
  bestDeliveries: number | null;
  medal: DownhillMedal | null;
  updatedAt: unknown;
}

export interface DailyMetricsDoc {
  date: string;
  newUsers: number;
  matchesPlayed: number;
  matchesByMode: Record<GameMode, number>;
  coinsEarned: number;
  coinsSpent: number;
  updatedAt: unknown;
}

export interface SystemConfigDoc {
  maintenanceMode: boolean;
  maintenanceMessageEn: string;
  maintenanceMessageId: string;
  announcementActive: boolean;
  announcementEn: string;
  announcementId: string;
  coinMultiplier: 1 | 1.5 | 2;
  registrationOpen: boolean;
  updatedAt?: unknown;
  updatedBy?: string;
}

export type AdminAuditAction =
  | 'adjust_coins'
  | 'update_unlocks'
  | 'ban_user'
  | 'unban_user'
  | 'reset_progression'
  | 'reset_stats'
  | 'reset_password'
  | 'change_role'
  | 'delete_leaderboard_entry'
  | 'delete_match_log'
  | 'update_system_config';

export interface AdminAuditLogDoc {
  id?: string;
  adminUid: string;
  adminUsername: string;
  action: AdminAuditAction;
  targetUid: string | null;
  targetUsername: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string;
  createdAt: unknown;
}
