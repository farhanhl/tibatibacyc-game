import Peer, { DataConnection } from 'peerjs';
import { BikeType, CyclistId } from './types';

export type MultiplayerRole = 'offline' | 'host' | 'client';

export interface PublicRoomInfo {
  code: string;
  roomName: string;
  hostName: string;
  players: number;
  maxPlayers: number;
}

export interface LocalPlayerPacket {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitchSlope: number;
  speed: number;
  lean: number;
  steerAngle: number;
  hopY: number;
  wheelieAngle: number;
  skidAngle: number;
  bikeType: BikeType;
  cyclistId?: CyclistId;
  onFoot: boolean;
  bikeX: number;
  bikeY: number;
  bikeZ: number;
  bikeYaw: number;
  walkPhase: number;
  sprinting: boolean;
  coasting: boolean;
  celebrating: boolean;
}

export interface RemotePlayerState extends LocalPlayerPacket {
  id: string;
  name: string;
  jerseyColor: string;
  accentColor: string;
  updatedAt: number;
}

export interface MultiplayerCallbacks {
  onPlayersChange: (players: RemotePlayerState[]) => void;
  onPlayerJoin: (name: string) => void;
  onPlayerLeave: (name: string) => void;
  onBell: (name: string, x: number, z: number) => void;
  onHostDisconnected: () => void;
}

const PUBLIC_SLOT_COUNT = 6;
const PUB_PREFIX = 'tibatibacyc-pub-';
const PRIV_PREFIX = 'tibatibacyc-room-';
const MAX_PLAYERS = 12;
const SEND_INTERVAL_MS = 68;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const PEER_CONFIG = {
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

const PEER_PALETTES: Array<{ jersey: string; accent: string }> = [
  { jersey: '#2563eb', accent: '#60a5fa' },
  { jersey: '#16a34a', accent: '#4ade80' },
  { jersey: '#d97706', accent: '#fbbf24' },
  { jersey: '#9333ea', accent: '#c084fc' },
  { jersey: '#0891b2', accent: '#22d3ee' },
  { jersey: '#db2777', accent: '#f472b6' },
  { jersey: '#4f46e5', accent: '#818cf8' },
  { jersey: '#059669', accent: '#34d399' },
  { jersey: '#ea580c', accent: '#fb923c' },
  { jersey: '#475569', accent: '#94a3b8' },
];

type WireMessage =
  | { type: 'room_info'; code: string; roomName: string; hostName: string; players: number; maxPlayers: number }
  | { type: 'room_full' }
  | { type: 'hello'; name: string; state: LocalPlayerPacket }
  | { type: 'welcome'; code: string; roomName: string; hostId: string }
  | { type: 'state'; state: LocalPlayerPacket }
  | { type: 'world'; players: RemotePlayerState[] }
  | { type: 'bell'; id?: string; name?: string; x: number; z: number };

interface ClientSlot {
  conn: DataConnection;
  id: string;
  name: string;
  jerseyColor: string;
  accentColor: string;
  state: LocalPlayerPacket | null;
}

function makeDefaultPacket(): LocalPlayerPacket {
  return {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitchSlope: 0,
    speed: 0,
    lean: 0,
    steerAngle: 0,
    hopY: 0,
    wheelieAngle: 0,
    skidAngle: 0,
    bikeType: 'roadbike',
    cyclistId: 'cyclist-1',
    onFoot: false,
    bikeX: 0,
    bikeY: 0,
    bikeZ: 0,
    bikeYaw: 0,
    walkPhase: 0,
    sprinting: false,
    coasting: false,
    celebrating: false,
  };
}

function generatePrivateCode(): string {
  let out = 'BKS';
  for (let i = 0; i < 3; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export class FreeRoamMultiplayer {
  private readonly callbacks: MultiplayerCallbacks;
  private peer: Peer | null = null;
  private role: MultiplayerRole = 'offline';
  private roomCode: string | null = null;
  private roomName = 'Gowes Bekasi';
  private localName = 'Goweser';
  private selfId = '';
  private lastLocalState: LocalPlayerPacket = makeDefaultPacket();
  private lastSendMs = 0;

  // Host state
  private readonly clients = new Map<string, ClientSlot>();
  private broadcastTimer: number | null = null;
  private paletteCounter = 0;

  // Client state
  private hostConn: DataConnection | null = null;
  private readonly remotePlayers = new Map<string, RemotePlayerState>();

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  static sanitizeCode(raw: string): string {
    return raw
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]/g, '');
  }

  static codeToPeerId(rawCode: string): string {
    const code = FreeRoamMultiplayer.sanitizeCode(rawCode);
    const pubMatch = /^BEKASI-([1-6])$/.exec(code);
    if (pubMatch) {
      return `${PUB_PREFIX}${pubMatch[1]}`;
    }
    return `${PRIV_PREFIX}${code}`;
  }

  /** Probes well-known public slots BEKASI-1..BEKASI-6 concurrently via PeerJS. */
  async scanPublicRooms(timeoutMs = 2400): Promise<PublicRoomInfo[]> {
    return new Promise((resolve) => {
      let settled = false;
      const results = new Map<string, PublicRoomInfo | null>();
      const probePeer = new Peer(PEER_CONFIG);
      const activeConns: DataConnection[] = [];

      const finish = (): void => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        for (const c of activeConns) {
          try {
            c.close();
          } catch {
            // ignore
          }
        }
        try {
          probePeer.destroy();
        } catch {
          // ignore
        }
        const rooms: PublicRoomInfo[] = [];
        for (let i = 1; i <= PUBLIC_SLOT_COUNT; i++) {
          const info = results.get(`${PUB_PREFIX}${i}`);
          if (info) rooms.push(info);
        }
        rooms.sort((a, b) => a.code.localeCompare(b.code));
        resolve(rooms);
      };

      const maybeDone = (): void => {
        if (results.size >= PUBLIC_SLOT_COUNT) finish();
      };

      const timer = window.setTimeout(finish, timeoutMs);

      probePeer.on('error', (err) => {
        if (err.type === 'peer-unavailable') {
          const match = /tibatibacyc-pub-[1-6]/.exec(err.message);
          if (match) {
            results.set(match[0], null);
            maybeDone();
            return;
          }
        }
        if (err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error') {
          finish();
        }
      });

      probePeer.on('open', () => {
        for (let i = 1; i <= PUBLIC_SLOT_COUNT; i++) {
          const targetId = `${PUB_PREFIX}${i}`;
          const conn = probePeer.connect(targetId, {
            metadata: { probe: true },
            reliable: true,
          });
          activeConns.push(conn);

          conn.on('data', (raw) => {
            const msg = raw as WireMessage;
            if (msg && msg.type === 'room_info') {
              results.set(targetId, {
                code: msg.code,
                roomName: msg.roomName,
                hostName: msg.hostName,
                players: msg.players,
                maxPlayers: msg.maxPlayers,
              });
              try {
                conn.close();
              } catch {
                // ignore
              }
              maybeDone();
            }
          });

          conn.on('error', () => {
            if (!results.has(targetId)) {
              results.set(targetId, null);
              maybeDone();
            }
          });

          conn.on('close', () => {
            if (!results.has(targetId)) {
              results.set(targetId, null);
              maybeDone();
            }
          });
        }
      });
    });
  }

  async hostRoom(
    playerName: string,
    roomName: string,
    isPublic: boolean,
    initialState?: LocalPlayerPacket
  ): Promise<{ code: string; isPublic: boolean; fallbackPrivate: boolean }> {
    this.leave();
    this.localName = playerName.trim() || 'Goweser';
    this.roomName = roomName.trim() || 'Gowes Bekasi';
    if (initialState) this.lastLocalState = initialState;

    const tryClaimId = (peerId: string): Promise<Peer> => {
      return new Promise((resolve, reject) => {
        const p = new Peer(peerId, PEER_CONFIG);
        let opened = false;
        const timer = window.setTimeout(() => {
          if (!opened) {
            try {
              p.destroy();
            } catch {
              // ignore
            }
            reject(new Error('timeout'));
          }
        }, 6000);

        p.on('open', () => {
          opened = true;
          window.clearTimeout(timer);
          resolve(p);
        });
        p.on('error', (err) => {
          if (!opened) {
            window.clearTimeout(timer);
            try {
              p.destroy();
            } catch {
              // ignore
            }
            reject(err);
          }
        });
      });
    };

    let claimedPeer: Peer | null = null;
    let finalCode = '';
    let finalPublic = isPublic;
    let fallbackPrivate = false;

    if (isPublic) {
      for (let i = 1; i <= PUBLIC_SLOT_COUNT; i++) {
        const peerId = `${PUB_PREFIX}${i}`;
        try {
          claimedPeer = await tryClaimId(peerId);
          finalCode = `BEKASI-${i}`;
          break;
        } catch (err) {
          const type = (err as { type?: string }).type;
          if (type !== 'unavailable-id') {
            throw err;
          }
        }
      }
      if (!claimedPeer) {
        finalPublic = false;
        fallbackPrivate = true;
      }
    }

    if (!claimedPeer) {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = generatePrivateCode();
        try {
          claimedPeer = await tryClaimId(`${PRIV_PREFIX}${code}`);
          finalCode = code;
          break;
        } catch (err) {
          const type = (err as { type?: string }).type;
          if (type !== 'unavailable-id' || attempt === 4) {
            throw err;
          }
        }
      }
    }

    if (!claimedPeer) {
      throw new Error('Gagal membuat room PeerJS');
    }

    this.peer = claimedPeer;
    this.role = 'host';
    this.roomCode = finalCode;
    this.selfId = claimedPeer.id;

    this.peer.on('connection', (conn) => this.handleIncomingConnection(conn));
    this.peer.on('disconnected', () => {
      if (this.role === 'host' && this.peer && !this.peer.destroyed) {
        try {
          this.peer.reconnect();
        } catch {
          // ignore
        }
      }
    });
    this.peer.on('error', (err) => {
      if (err.type === 'disconnected' || err.type === 'network') {
        // Keep active WebRTC data channels running if signaling drops briefly
      }
    });

    this.broadcastTimer = window.setInterval(() => {
      this.broadcastWorldSnapshot();
    }, 70);

    this.callbacks.onPlayersChange([]);
    return { code: finalCode, isPublic: finalPublic, fallbackPrivate };
  }

  private handleIncomingConnection(conn: DataConnection): void {
    const meta = conn.metadata as { probe?: boolean } | undefined;
    if (meta?.probe) {
      conn.on('open', () => {
        const info: WireMessage = {
          type: 'room_info',
          code: this.roomCode ?? 'BEKASI-1',
          roomName: this.roomName,
          hostName: this.localName,
          players: this.getPlayerCount(),
          maxPlayers: MAX_PLAYERS,
        };
        try {
          conn.send(info);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          try {
            conn.close();
          } catch {
            // ignore
          }
        }, 350);
      });
      return;
    }

    if (this.getPlayerCount() >= MAX_PLAYERS) {
      conn.on('open', () => {
        try {
          conn.send({ type: 'room_full' } satisfies WireMessage);
        } catch {
          // ignore
        }
        window.setTimeout(() => {
          try {
            conn.close();
          } catch {
            // ignore
          }
        }, 250);
      });
      return;
    }

    const peerId = conn.peer;
    const palette = PEER_PALETTES[this.paletteCounter++ % PEER_PALETTES.length];
    let joined = false;

    const cleanup = (): void => {
      const existing = this.clients.get(peerId);
      if (!existing) return;
      this.clients.delete(peerId);
      this.remotePlayers.delete(peerId);
      if (joined) {
        this.callbacks.onPlayerLeave(existing.name);
      }
      this.emitPlayersChange();
      this.broadcastWorldSnapshot();
    };

    conn.on('data', (raw) => {
      const msg = raw as WireMessage;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'hello') {
        const cleanName = (msg.name || 'Goweser').trim().slice(0, 14) || 'Goweser';
        const slot: ClientSlot = {
          conn,
          id: peerId,
          name: cleanName,
          jerseyColor: palette.jersey,
          accentColor: palette.accent,
          state: msg.state ?? makeDefaultPacket(),
        };
        this.clients.set(peerId, slot);
        this.remotePlayers.set(peerId, {
          ...slot.state!,
          id: peerId,
          name: cleanName,
          jerseyColor: palette.jersey,
          accentColor: palette.accent,
          updatedAt: performance.now(),
        });
        joined = true;
        try {
          conn.send({
            type: 'welcome',
            code: this.roomCode ?? '',
            roomName: this.roomName,
            hostId: this.selfId,
          } satisfies WireMessage);
        } catch {
          // ignore
        }
        this.callbacks.onPlayerJoin(cleanName);
        this.emitPlayersChange();
        this.broadcastWorldSnapshot();
      } else if (msg.type === 'state') {
        const slot = this.clients.get(peerId);
        if (!slot) return;
        slot.state = msg.state;
        this.remotePlayers.set(peerId, {
          ...msg.state,
          id: peerId,
          name: slot.name,
          jerseyColor: slot.jerseyColor,
          accentColor: slot.accentColor,
          updatedAt: performance.now(),
        });
      } else if (msg.type === 'bell') {
        const slot = this.clients.get(peerId);
        if (!slot) return;
        this.callbacks.onBell(slot.name, msg.x, msg.z);
        const relay: WireMessage = {
          type: 'bell',
          id: peerId,
          name: slot.name,
          x: msg.x,
          z: msg.z,
        };
        for (const [otherId, other] of this.clients) {
          if (otherId !== peerId && other.conn.open) {
            try {
              other.conn.send(relay);
            } catch {
              // ignore
            }
          }
        }
      }
    });

    conn.on('close', cleanup);
    conn.on('error', cleanup);
  }

  private broadcastWorldSnapshot(): void {
    if (this.role !== 'host' || this.clients.size === 0) return;

    const now = performance.now();
    const list: RemotePlayerState[] = [
      {
        ...this.lastLocalState,
        id: this.selfId,
        name: this.localName,
        jerseyColor: '#d9463e',
        accentColor: '#ffffff',
        updatedAt: now,
      },
    ];
    for (const slot of this.clients.values()) {
      if (!slot.state) continue;
      list.push({
        ...slot.state,
        id: slot.id,
        name: slot.name,
        jerseyColor: slot.jerseyColor,
        accentColor: slot.accentColor,
        updatedAt: now,
      });
    }

    const packet: WireMessage = { type: 'world', players: list };
    for (const slot of this.clients.values()) {
      if (slot.conn.open) {
        try {
          slot.conn.send(packet);
        } catch {
          // ignore
        }
      }
    }
  }

  async joinRoom(
    rawCode: string,
    playerName: string,
    initialState: LocalPlayerPacket
  ): Promise<{ code: string; roomName: string }> {
    const cleanCode = FreeRoamMultiplayer.sanitizeCode(rawCode);
    if (!cleanCode) {
      throw new Error('Kode room tidak valid.');
    }

    this.leave();
    this.localName = playerName.trim() || 'Goweser';
    this.lastLocalState = initialState;

    const targetPeerId = FreeRoamMultiplayer.codeToPeerId(cleanCode);

    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new Peer(PEER_CONFIG);
      this.peer = peer;

      const fail = (message: string): void => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.leave();
        reject(new Error(message));
      };

      const timer = window.setTimeout(() => {
        fail('Waktu koneksi habis. Pastikan kode room benar & host masih aktif.');
      }, 6500);

      peer.on('error', (err) => {
        if (!settled) {
          if (err.type === 'peer-unavailable') {
            fail(`Room "${cleanCode}" tidak ditemukan atau host sudah keluar.`);
          } else {
            fail(`Gagal terhubung (${err.type || 'network'}).`);
          }
        }
      });

      peer.on('open', (id) => {
        this.selfId = id;
        const conn = peer.connect(targetPeerId, {
          reliable: false,
          serialization: 'json',
        });
        this.hostConn = conn;

        conn.on('open', () => {
          try {
            conn.send({
              type: 'hello',
              name: this.localName,
              state: this.lastLocalState,
            } satisfies WireMessage);
          } catch {
            fail('Gagal mengirim data masuk ke host.');
          }
        });

        conn.on('data', (raw) => {
          const msg = raw as WireMessage;
          if (!msg || typeof msg !== 'object') return;

          if (msg.type === 'room_full') {
            fail('Room sudah penuh (maksimal 12 pemain).');
            return;
          }

          if (msg.type === 'welcome' && !settled) {
            settled = true;
            window.clearTimeout(timer);
            this.role = 'client';
            this.roomCode = msg.code || cleanCode;
            this.roomName = msg.roomName || 'Gowes Bekasi';
            this.emitPlayersChange();
            resolve({ code: this.roomCode, roomName: this.roomName });
            return;
          }

          if (msg.type === 'world' && settled) {
            const seen = new Set<string>();
            let listChanged = false;

            for (const p of msg.players) {
              if (p.id === this.selfId) continue;
              seen.add(p.id);
              const existed = this.remotePlayers.has(p.id);
              this.remotePlayers.set(p.id, p);
              if (!existed) {
                listChanged = true;
                this.callbacks.onPlayerJoin(p.name);
              }
            }

            for (const [existingId, existing] of this.remotePlayers) {
              if (!seen.has(existingId)) {
                this.remotePlayers.delete(existingId);
                listChanged = true;
                this.callbacks.onPlayerLeave(existing.name);
              }
            }

            if (listChanged) {
              this.emitPlayersChange();
            }
          } else if (msg.type === 'bell' && settled) {
            if (msg.id && msg.id === this.selfId) return;
            this.callbacks.onBell(msg.name || 'Goweser', msg.x, msg.z);
          }
        });

        conn.on('close', () => {
          if (!settled) {
            fail('Koneksi ke host terputus.');
          } else if (this.role === 'client') {
            this.leave();
            this.callbacks.onHostDisconnected();
          }
        });

        conn.on('error', () => {
          if (!settled) {
            fail('Gagal membuka saluran data WebRTC ke host.');
          }
        });
      });
    });
  }

  sendLocalState(state: LocalPlayerPacket): void {
    this.lastLocalState = state;
    if (this.role !== 'client' || !this.hostConn || !this.hostConn.open) return;

    const now = performance.now();
    if (now - this.lastSendMs < SEND_INTERVAL_MS) return;
    this.lastSendMs = now;

    try {
      this.hostConn.send({ type: 'state', state } satisfies WireMessage);
    } catch {
      // ignore
    }
  }

  sendBell(x: number, z: number): void {
    if (this.role === 'host') {
      const msg: WireMessage = {
        type: 'bell',
        id: this.selfId,
        name: this.localName,
        x,
        z,
      };
      for (const slot of this.clients.values()) {
        if (slot.conn.open) {
          try {
            slot.conn.send(msg);
          } catch {
            // ignore
          }
        }
      }
    } else if (this.role === 'client' && this.hostConn && this.hostConn.open) {
      try {
        this.hostConn.send({ type: 'bell', x, z } satisfies WireMessage);
      } catch {
        // ignore
      }
    }
  }

  leave(): void {
    if (this.broadcastTimer !== null) {
      window.clearInterval(this.broadcastTimer);
      this.broadcastTimer = null;
    }
    for (const slot of this.clients.values()) {
      try {
        slot.conn.close();
      } catch {
        // ignore
      }
    }
    this.clients.clear();

    if (this.hostConn) {
      try {
        this.hostConn.close();
      } catch {
        // ignore
      }
      this.hostConn = null;
    }

    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }

    const hadPeers = this.remotePlayers.size > 0;
    this.remotePlayers.clear();
    this.role = 'offline';
    this.roomCode = null;
    this.selfId = '';
    if (hadPeers) {
      this.emitPlayersChange();
    }
  }

  isConnected(): boolean {
    return this.role === 'host' || this.role === 'client';
  }

  getRole(): MultiplayerRole {
    return this.role;
  }

  getRoomCode(): string | null {
    return this.roomCode;
  }

  getRoomName(): string {
    return this.roomName;
  }

  getPlayerCount(): number {
    return 1 + this.remotePlayers.size;
  }

  getRemotePlayers(): RemotePlayerState[] {
    return Array.from(this.remotePlayers.values());
  }

  private emitPlayersChange(): void {
    this.callbacks.onPlayersChange(this.getRemotePlayers());
  }
}
