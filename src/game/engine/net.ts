import type { DataConnection, Peer as PeerType } from 'peerjs';
import { DifficultyId, MAX_PLAYERS } from '../survivalData';

export interface NetRoomInfo {
  code: string;
  slot: number;
  title: string;
  diff: DifficultyId;
  cnt: number;
  max: number;
  pub: boolean;
}

export interface NetCallbacks {
  onStatus: (msg: string) => void;
  onRoomsUpdated: (rooms: NetRoomInfo[]) => void;
  onHostCreated: (info: { code: string; label: string }) => void;
  onData: (msg: Record<string, unknown>, conn: DataConnection) => void;
  onPeerClose: (conn: DataConnection) => void;
  onSignalUpdate: (state: { active: boolean; connected: boolean; label: string }) => void;
  getInitPayload: () => Record<string, unknown>;
  getPlayerPayload: () => Record<string, unknown>;
  getRoomMeta: () => NetRoomInfo;
}

const PUB_SLOTS = 8;

export class SurvivalNet {
  public peer: PeerType | null = null;
  public conns: DataConnection[] = [];
  public guest = false;
  public id = '';
  public code = '';
  public title = '';
  public pub = true;
  public slot = 0;

  private pubBeacon: PeerType | null = null;
  private scanPeer: PeerType | null = null;
  private PeerCtor: (new (id?: string) => PeerType) | null = null;
  private cb: NetCallbacks;
  private sigTimer = 0;

  constructor(cb: NetCallbacks) {
    this.cb = cb;
    this.sigTimer = window.setInterval(() => this.emitSignal(), 1200);
  }

  private async ensurePeerLib(): Promise<(new (id?: string) => PeerType) | null> {
    if (this.PeerCtor) return this.PeerCtor;
    try {
      const mod = await import('peerjs');
      const ctor = mod.Peer || (mod as unknown as { default: new (id?: string) => PeerType }).default;
      this.PeerCtor = ctor;
      return ctor;
    } catch {
      return null;
    }
  }

  public count(): number {
    return 1 + this.conns.filter((c) => c.open).length;
  }

  public isActive(): boolean {
    return this.conns.length > 0 || (!!this.peer && !this.guest);
  }

  public send(msg: Record<string, unknown>, skip?: DataConnection): void {
    for (const c of this.conns) {
      if (c !== skip && c.open) {
        try {
          c.send(msg);
        } catch {
          // ignore transient send error
        }
      }
    }
  }

  public emitSignal(): void {
    const p = this.peer;
    if (!p) {
      this.cb.onSignalUpdate({ active: false, connected: false, label: '' });
      return;
    }
    const ok = p.open && !p.disconnected && (!this.guest || this.conns.some((c) => c.open));
    this.cb.onSignalUpdate({
      active: true,
      connected: ok,
      label: ok
        ? this.guest
          ? `Terhubung P2P (${this.count()}/${MAX_PLAYERS})`
          : `Room ${this.code} aktif (${this.count()}/${MAX_PLAYERS})`
        : 'Menyambungkan sinyal P2P...',
    });
  }

  public reconnect(): void {
    if (this.peer && this.peer.disconnected) {
      this.peer.reconnect();
    }
  }

  public close(): void {
    this.code = '';
    this.slot = 0;
    this.conns.forEach((c) => {
      try {
        c.close();
      } catch {
        // ignore
      }
    });
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
    }
    if (this.pubBeacon) {
      try {
        this.pubBeacon.destroy();
      } catch {
        // ignore
      }
      this.pubBeacon = null;
    }
    if (this.scanPeer) {
      try {
        this.scanPeer.destroy();
      } catch {
        // ignore
      }
      this.scanPeer = null;
    }
    this.peer = null;
    this.conns = [];
    this.guest = false;
    this.id = '';
    this.emitSignal();
  }

  public async host(title: string, isPub: boolean): Promise<void> {
    const Peer = await this.ensurePeerLib();
    if (!Peer) {
      this.cb.onStatus('PeerJS tidak tersedia. Multiplayer membutuhkan koneksi internet.');
      return;
    }
    this.close();
    const code = [...Array(5)]
      .map(() => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)])
      .join('');
    this.cb.onStatus('Membuat room P2P...');
    this.tryHostSlot(Peer, 1, code, title, isPub);
  }

  private tryHostSlot(
    Peer: new (id?: string) => PeerType,
    slot: number,
    code: string,
    title: string,
    isPub: boolean,
  ): void {
    const targetId = isPub ? `flight407-pub-${slot}` : `flight407-${code}`;
    const p = new Peer(targetId);
    p.on('error', (e: { type?: string }) => {
      if (isPub && e.type === 'unavailable-id' && slot < PUB_SLOTS) {
        try {
          p.destroy();
        } catch {
          // ignore
        }
        this.tryHostSlot(Peer, slot + 1, code, title, true);
        return;
      }
      if (isPub && e.type === 'unavailable-id') {
        try {
          p.destroy();
        } catch {
          // ignore
        }
        this.cb.onStatus('Slot publik penuh, membuat room privat...');
        this.tryHostSlot(Peer, 0, code, title, false);
        return;
      }
      this.cb.onStatus(`Koneksi P2P: ${e.type || 'tidak tersedia'}`);
    });

    p.on('open', (id: string) => {
      this.peer = p;
      this.id = id;
      this.guest = false;
      this.code = code;
      this.title = title;
      this.pub = isPub;
      this.slot = slot;

      p.on('connection', (c: DataConnection) => {
        c.on('open', () => {
          if (this.count() >= MAX_PLAYERS) {
            c.send({ t: 'full' });
            setTimeout(() => {
              try {
                c.close();
              } catch {
                // ignore
              }
            }, 300);
            return;
          }
          let joined = false;
          c.on('data', (raw: unknown) => {
            const m = raw as Record<string, unknown>;
            if (m && m.t === 'info') {
              c.send({ t: 'roomInfo', ...this.cb.getRoomMeta() });
              setTimeout(() => {
                try {
                  c.close();
                } catch {
                  // ignore
                }
              }, 350);
              return;
            }
            if (!joined) {
              joined = true;
              this.conns.push(c);
              c.send(this.cb.getInitPayload());
              c.send(this.cb.getPlayerPayload());
              c.on('close', () => {
                this.conns = this.conns.filter((x) => x !== c);
                this.cb.onPeerClose(c);
              });
            }
            this.cb.onData(m, c);
          });
        });
      });

      if (isPub) {
        try {
          this.pubBeacon = new Peer(`flight407-${code}`);
          this.pubBeacon.on('connection', (c: DataConnection) => {
            c.on('open', () => {
              c.send({ t: 'redirect', to: id });
              setTimeout(() => {
                try {
                  c.close();
                } catch {
                  // ignore
                }
              }, 450);
            });
          });
        } catch {
          // ignore beacon error
        }
      }

      const label = isPub ? `Room ${slot}: ${title}` : `Privat: ${title}`;
      this.cb.onHostCreated({ code, label });
      this.cb.onStatus(`Room siap (P2P). Maks ${MAX_PLAYERS} pemain.`);
      this.emitSignal();
    });
  }

  public async joinByCode(rawCode: string): Promise<void> {
    const code = rawCode.trim().toUpperCase();
    if (code.length !== 5) {
      this.cb.onStatus('Kode room harus 5 karakter.');
      return;
    }
    await this.connectToTarget(`flight407-${code}`);
  }

  public async connectToTarget(targetId: string): Promise<void> {
    const Peer = await this.ensurePeerLib();
    if (!Peer) {
      this.cb.onStatus('PeerJS tidak tersedia. Cek koneksi internet.');
      return;
    }
    this.close();
    this.guest = true;
    this.cb.onStatus('Menghubungkan ke room P2P...');
    const p = new Peer();
    this.peer = p;
    p.on('error', (e: { type?: string }) => {
      this.cb.onStatus(
        e.type === 'peer-unavailable'
          ? 'Room tidak ditemukan atau sudah tutup.'
          : `Gagal terhubung: ${e.type || 'jaringan'}`,
      );
    });
    p.on('open', (id: string) => {
      this.id = id;
      const c = p.connect(targetId, { reliable: true });
      let redirected = false;
      c.on('data', (raw: unknown) => {
        const m = raw as Record<string, unknown>;
        if (m && m.t === 'redirect' && !redirected && typeof m.to === 'string') {
          redirected = true;
          try {
            c.close();
          } catch {
            // ignore
          }
          const c2 = p.connect(m.to, { reliable: true });
          c2.on('open', () => {
            this.conns = [c2];
            c2.send({ t: 'hello' });
            this.cb.onStatus('Terhubung! Memuat pulau...');
          });
          c2.on('data', (d: unknown) => this.cb.onData(d as Record<string, unknown>, c2));
          c2.on('close', () => {
            this.conns = this.conns.filter((x) => x !== c2);
            this.cb.onPeerClose(c2);
          });
          return;
        }
        this.cb.onData(m, c);
      });
      c.on('open', () => {
        if (!redirected) {
          this.conns = [c];
          c.send({ t: 'hello' });
          this.cb.onStatus('Terhubung! Memuat pulau...');
        }
      });
      c.on('close', () => {
        if (!redirected) {
          this.conns = this.conns.filter((x) => x !== c);
          this.cb.onPeerClose(c);
        }
      });
    });
  }

  public async scanRooms(): Promise<void> {
    const Peer = await this.ensurePeerLib();
    if (!Peer) {
      this.cb.onRoomsUpdated([]);
      this.cb.onStatus('PeerJS tidak termuat — mode offline.');
      return;
    }
    const found: NetRoomInfo[] = [];
    let pending = PUB_SLOTS;
    try {
      if (this.scanPeer) this.scanPeer.destroy();
    } catch {
      // ignore
    }
    const sp = new Peer();
    this.scanPeer = sp;
    const finishOne = () => {
      pending--;
      if (pending <= 0 || found.length) {
        found.sort((a, b) => a.slot - b.slot);
        this.cb.onRoomsUpdated([...found]);
      }
    };
    sp.on('error', () => {
      this.cb.onRoomsUpdated([]);
    });
    sp.on('open', () => {
      for (let s = 1; s <= PUB_SLOTS; s++) {
        const c = sp.connect(`flight407-pub-${s}`, { reliable: true });
        let done = false;
        const fin = () => {
          if (!done) {
            done = true;
            try {
              c.close();
            } catch {
              // ignore
            }
            finishOne();
          }
        };
        c.on('open', () => c.send({ t: 'info' }));
        c.on('data', (raw: unknown) => {
          const m = raw as Record<string, unknown>;
          if (m && m.t === 'roomInfo') {
            found.push(m as unknown as NetRoomInfo);
            fin();
          }
        });
        c.on('error', fin);
        setTimeout(fin, 2200);
      }
    });
  }

  public dispose(): void {
    window.clearInterval(this.sigTimer);
    this.close();
  }
}
