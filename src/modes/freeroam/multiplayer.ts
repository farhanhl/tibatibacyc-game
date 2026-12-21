import Peer, { DataConnection } from 'peerjs';
import { t } from '../../core/i18n';
import { BikeType, CyclistId } from '../../core/types';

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
  emote?: 'wave' | 'drink' | 'eat' | null;
  chatText?: string | null;
  onBoat?: 'speedboat' | 'banana' | 'kapal' | null;
  crashed?: boolean;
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
  onEmote?: (id: string, name: string, emote: 'wave' | 'drink' | 'eat', chatText: string) => void;
  onDuelStart?: (hostName: string, targetName: string, targetX: number, targetZ: number) => void;
  onDuelFinish?: (name: string, timeSec: number) => void;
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
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun3.l.google.com:19302' },
      { urls: 'stun:stun4.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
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
  | { type: 'probe' }
  | { type: 'room_info'; code: string; roomName: string; hostName: string; players: number; maxPlayers: number }
  | { type: 'room_full' }
  | { type: 'hello'; name: string; state: LocalPlayerPacket }
  | { type: 'welcome'; code: string; roomName: string; hostId: string }
  | { type: 'state'; state: LocalPlayerPacket }
  | { type: 'world'; players: RemotePlayerState[] }
  | { type: 'bell'; id?: string; name?: string; x: number; z: number }
  | { type: 'emote'; id?: string; name?: string; emote: 'wave' | 'drink' | 'eat'; chatText: string }
  | { type: 'duel_start'; id?: string; hostName: string; targetName: string; targetX: number; targetZ: number }
  | { type: 'duel_finish'; id?: string; name: string; timeSec: number };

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
  private hostKeepaliveTimer: number | null = null;
  private paletteCounter = 0;

  // Client state
  private hostConn: DataConnection | null = null;
  private readonly remotePlayers = new Map<string, RemotePlayerState>();
  private sessionToken = 0;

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
  async scanPublicRooms(
    timeoutMs = 5500,
    onRoomFound?: (rooms: PublicRoomInfo[]) => void
  ): Promise<PublicRoomInfo[]> {
    return new Promise((resolve) => {
      let settled = false;
      const results = new Map<string, PublicRoomInfo | null>();
      const probePeer = new Peer(PEER_CONFIG);
      const activeConns: DataConnection[] = [];

      const collectRooms = (): PublicRoomInfo[] => {
        const rooms: PublicRoomInfo[] = [];
        for (let i = 1; i <= PUBLIC_SLOT_COUNT; i++) {
          const info = results.get(`${PUB_PREFIX}${i}`);
          if (info) rooms.push(info);
        }
        rooms.sort((a, b) => a.code.localeCompare(b.code));
        return rooms;
      };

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
        resolve(collectRooms());
      };

      const maybeDone = (): void => {
        if (results.size >= PUBLIC_SLOT_COUNT) finish();
      };

      let timer = window.setTimeout(finish, timeoutMs + 2500);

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
        window.clearTimeout(timer);
        timer = window.setTimeout(finish, timeoutMs);

        for (let i = 1; i <= PUBLIC_SLOT_COUNT; i++) {
          const targetId = `${PUB_PREFIX}${i}`;
          const conn = probePeer.connect(targetId, {
            metadata: { probe: true },
            reliable: true,
            serialization: 'json',
          });
          activeConns.push(conn);

          conn.on('open', () => {
            try {
              conn.send({ type: 'probe' } satisfies WireMessage);
            } catch {
              // ignore
            }
          });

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
              onRoomFound?.(collectRooms());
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
    const myToken = this.sessionToken;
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
        if (myToken !== this.sessionToken) throw new Error('cancelled');
        const peerId = `${PUB_PREFIX}${i}`;
        try {
          claimedPeer = await tryClaimId(peerId);
          if (myToken !== this.sessionToken) {
            try {
              claimedPeer.destroy();
            } catch {
              // ignore
            }
            throw new Error('cancelled');
          }
          finalCode = `BEKASI-${i}`;
          break;
        } catch (err) {
          if (myToken !== this.sessionToken) throw new Error('cancelled');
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
        if (myToken !== this.sessionToken) throw new Error('cancelled');
        const code = generatePrivateCode();
        try {
          claimedPeer = await tryClaimId(`${PRIV_PREFIX}${code}`);
          if (myToken !== this.sessionToken) {
            try {
              claimedPeer.destroy();
            } catch {
              // ignore
            }
            throw new Error('cancelled');
          }
          finalCode = code;
          break;
        } catch (err) {
          if (myToken !== this.sessionToken) throw new Error('cancelled');
          const type = (err as { type?: string }).type;
          if (type !== 'unavailable-id' || attempt === 4) {
            throw err;
          }
        }
      }
    }

    if (!claimedPeer || myToken !== this.sessionToken) {
      if (claimedPeer) {
        try {
          claimedPeer.destroy();
        } catch {
          // ignore
        }
      }
      throw new Error(myToken !== this.sessionToken ? 'cancelled' : t('mp_err_peerjs'));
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

    this.hostKeepaliveTimer = window.setInterval(() => {
      if (this.role === 'host' && this.peer && !this.peer.destroyed && this.peer.disconnected) {
        try {
          this.peer.reconnect();
        } catch {
          // ignore
        }
      }
    }, 15000);

    this.callbacks.onPlayersChange([]);
    return { code: finalCode, isPublic: finalPublic, fallbackPrivate };
  }

  private handleIncomingConnection(conn: DataConnection): void {
    const meta = conn.metadata as { probe?: boolean } | undefined;
    if (meta?.probe) {
      let sent = false;
      const sendRoomInfo = (): void => {
        if (sent) return;
        sent = true;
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
        }, 700);
      };
      if (conn.open) {
        sendRoomInfo();
      }
      conn.on('open', sendRoomInfo);
      conn.on('data', (raw) => {
        if ((raw as WireMessage)?.type === 'probe') {
          sendRoomInfo();
        }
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
      } else if (msg.type === 'emote') {
        const slot = this.clients.get(peerId);
        if (!slot) return;
        this.callbacks.onEmote?.(peerId, slot.name, msg.emote, msg.chatText);
        const relay: WireMessage = {
          type: 'emote',
          id: peerId,
          name: slot.name,
          emote: msg.emote,
          chatText: msg.chatText,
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
      } else if (msg.type === 'duel_start') {
        const slot = this.clients.get(peerId);
        if (!slot) return;
        this.callbacks.onDuelStart?.(slot.name, msg.targetName, msg.targetX, msg.targetZ);
        const relay: WireMessage = { ...msg, id: peerId, hostName: slot.name };
        for (const [otherId, other] of this.clients) {
          if (otherId !== peerId && other.conn.open) {
            try {
              other.conn.send(relay);
            } catch {
              // ignore
            }
          }
        }
      } else if (msg.type === 'duel_finish') {
        const slot = this.clients.get(peerId);
        if (!slot) return;
        this.callbacks.onDuelFinish?.(slot.name, msg.timeSec);
        const relay: WireMessage = { ...msg, id: peerId, name: slot.name };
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
      throw new Error(t('mp_err_invalid_code'));
    }

    this.leave();
    const myToken = this.sessionToken;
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
        if (myToken === this.sessionToken) {
          this.leave();
        } else {
          try {
            peer.destroy();
          } catch {
            // ignore
          }
        }
        reject(new Error(message));
      };

      const timer = window.setTimeout(() => {
        fail(t('mp_err_timeout'));
      }, 10000);

      peer.on('error', (err) => {
        if (myToken !== this.sessionToken) return;
        if (!settled) {
          if (err.type === 'peer-unavailable') {
            fail(t('mp_err_not_found', { code: cleanCode }));
          } else {
            fail(t('mp_err_network', { type: err.type || 'network' }));
          }
        }
      });

      peer.on('open', (id) => {
        if (myToken !== this.sessionToken) {
          try {
            peer.destroy();
          } catch {
            // ignore
          }
          return;
        }
        this.selfId = id;
        const conn = peer.connect(targetPeerId, {
          reliable: false,
          serialization: 'json',
        });
        this.hostConn = conn;

        conn.on('open', () => {
          if (myToken !== this.sessionToken) return;
          try {
            conn.send({
              type: 'hello',
              name: this.localName,
              state: this.lastLocalState,
            } satisfies WireMessage);
          } catch {
            fail(t('mp_err_send_join'));
          }
        });

        conn.on('data', (raw) => {
          if (myToken !== this.sessionToken) return;
          const msg = raw as WireMessage;
          if (!msg || typeof msg !== 'object') return;

          if (msg.type === 'room_full') {
            fail(t('mp_err_full'));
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
          } else if (msg.type === 'emote' && settled) {
            if (msg.id && msg.id === this.selfId) return;
            this.callbacks.onEmote?.(msg.id || '', msg.name || 'Goweser', msg.emote, msg.chatText);
          } else if (msg.type === 'duel_start' && settled) {
            if (msg.id && msg.id === this.selfId) return;
            this.callbacks.onDuelStart?.(msg.hostName, msg.targetName, msg.targetX, msg.targetZ);
          } else if (msg.type === 'duel_finish' && settled) {
            if (msg.id && msg.id === this.selfId) return;
            this.callbacks.onDuelFinish?.(msg.name, msg.timeSec);
          }
        });

        conn.on('close', () => {
          if (myToken !== this.sessionToken) return;
          if (!settled) {
            fail(t('mp_err_host_dc'));
          } else if (this.role === 'client') {
            this.leave();
            this.callbacks.onHostDisconnected();
          }
        });

        conn.on('error', () => {
          if (myToken !== this.sessionToken) return;
          if (!settled) {
            fail(t('mp_err_webrtc'));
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

  private broadcastMessage(msg: WireMessage): void {
    if (this.role === 'host') {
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
        this.hostConn.send(msg);
      } catch {
        // ignore
      }
    }
  }

  sendEmote(emote: 'wave' | 'drink' | 'eat', chatText: string): void {
    this.broadcastMessage({
      type: 'emote',
      id: this.selfId,
      name: this.localName,
      emote,
      chatText,
    });
  }

  sendDuelStart(targetName: string, targetX: number, targetZ: number): void {
    this.broadcastMessage({
      type: 'duel_start',
      id: this.selfId,
      hostName: this.localName,
      targetName,
      targetX,
      targetZ,
    });
  }

  sendDuelFinish(timeSec: number): void {
    this.broadcastMessage({
      type: 'duel_finish',
      id: this.selfId,
      name: this.localName,
      timeSec,
    });
  }

  leave(): void {
    this.sessionToken++;
    if (this.broadcastTimer !== null) {
      window.clearInterval(this.broadcastTimer);
      this.broadcastTimer = null;
    }
    if (this.hostKeepaliveTimer !== null) {
      window.clearInterval(this.hostKeepaliveTimer);
      this.hostKeepaliveTimer = null;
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
