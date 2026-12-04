// PeerJS host: owns the room id, accepts phone controllers, reconnects by itself.
import Peer from 'peerjs';
import { PEER_PREFIX, PEER_OPTS } from '../common/net.js';

export class HostNet {
  constructor(handlers) {
    this.h = handlers; // { onHello(cid, msg), onDown(cid), onUp(cid), onChef(cid, chef), onLeave(cid), onStatus(s), onCode(code) }
    this.conns = new Map(); // cid -> conn
    this.lastSeen = new Map();
    this.peer = null;
    this.code = null;
    this.tries = 0;
    this.status = 'connecting';
    setInterval(() => this.watchdog(), 2000);
  }

  start() {
    let code = sessionStorage.getItem('mb-room');
    if (!code) code = String(1000 + Math.floor(Math.random() * 9000));
    this.open(code);
  }

  open(code) {
    this.code = code;
    sessionStorage.setItem('mb-room', code);
    this.h.onCode && this.h.onCode(code);
    this.setStatus('connecting');
    if (this.peer) { try { this.peer.destroy(); } catch {} }
    const peer = new Peer(PEER_PREFIX + code, PEER_OPTS);
    this.peer = peer;
    peer.on('open', () => { this.tries = 0; this.setStatus('online'); });
    peer.on('connection', (conn) => this.accept(conn));
    peer.on('disconnected', () => {
      if (this.peer !== peer || peer.destroyed) return;
      this.setStatus('connecting');
      setTimeout(() => { if (this.peer === peer && !peer.destroyed && peer.disconnected) try { peer.reconnect(); } catch {} }, 1000);
    });
    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      const t = err && err.type;
      if (t === 'unavailable-id') {
        // the id may still be held by our own previous page for a few seconds
        this.tries++;
        const next = this.tries > 4 ? String(1000 + Math.floor(Math.random() * 9000)) : code;
        if (this.tries > 4) this.tries = 0;
        setTimeout(() => this.open(next), 2500);
      } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(t)) {
        this.setStatus('connecting');
        setTimeout(() => { if (this.peer === peer) this.open(code); }, 3000);
      }
    });
  }

  setStatus(s) { this.status = s; this.h.onStatus && this.h.onStatus(s); }

  accept(conn) {
    let cid = null;
    conn.on('data', (msg) => {
      if (!msg || typeof msg !== 'object') return;
      if (cid) this.lastSeen.set(cid, Date.now());
      switch (msg.t) {
        case 'hello': {
          cid = String(msg.cid || '').slice(0, 40);
          if (!cid) return;
          const old = this.conns.get(cid);
          if (old && old !== conn) { try { old.close(); } catch {} }
          this.conns.set(cid, conn);
          this.lastSeen.set(cid, Date.now());
          this.h.onHello(cid, msg);
          break;
        }
        case 'peek':
          this.h.onPeek && this.h.onPeek(conn);
          break;
        case 'down': if (cid) this.h.onDown(cid); break;
        case 'up': if (cid) this.h.onUp(cid); break;
        case 'chef': if (cid) this.h.onChef(cid, msg.chef); break;
        case 'cycle': if (cid) this.h.onCycle && this.h.onCycle(cid, Number(msg.dir) || 1); break;
        case 'name': if (cid) this.h.onName && this.h.onName(cid, msg.name); break;
        case 'leave': if (cid) { this.h.onQuit && this.h.onQuit(cid); } break;
        case 'ping': try { conn.send({ t: 'pong' }); } catch {} break;
      }
    });
    conn.on('open', () => { this.h.onPeek && this.h.onPeek(conn); });
    const gone = () => {
      if (cid && this.conns.get(cid) === conn) {
        this.conns.delete(cid);
        this.h.onLeave(cid);
      }
    };
    conn.on('close', gone);
    conn.on('error', gone);
  }

  watchdog() {
    const now = Date.now();
    for (const [cid, conn] of this.conns) {
      if (now - (this.lastSeen.get(cid) || 0) > 9000) {
        this.conns.delete(cid);
        try { conn.close(); } catch {}
        this.h.onLeave(cid);
      }
    }
  }

  send(cid, msg) {
    const c = this.conns.get(cid);
    if (c && c.open) { try { c.send(msg); } catch {} }
  }

  sendConn(conn, msg) { if (conn && conn.open) { try { conn.send(msg); } catch {} } }

  broadcast(msg) { for (const cid of this.conns.keys()) this.send(cid, msg); }
}
