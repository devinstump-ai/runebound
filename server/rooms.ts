import { randomBytes, randomInt } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { Sim } from './sim.ts'
import { HEROES } from '../shared/heroes.ts'
import { MAPS } from '../shared/maps.ts'
import type { Command, Frame, HeroId, Input, Lobby, Mode, Player, Team } from '../shared/types.ts'
import type { Channel, Connection } from './transport.ts'

type Room = Lobby & { game?: Sim, step: number }
type Guest = {
  id: string
  token: string
  room?: Room
  peer?: Peer
  expires: number
}
type Peer = {
  socket: Channel
  guest?: Guest
  last: number
  credit: number
  actions: number
  seq: number
  lastPing: number
}

const HERO_IDS = Object.keys(HEROES) as HeroId[]
const BOT_NAMES = ['Harrow', 'Vesper', 'Briar', 'Kestrel', 'Ash', 'Sigil']
const CASTS = ['q', 'e', 'r', 'f', 'space', 'b']
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const capacity = (mode: Mode) => mode === 'duel' ? 2 : 6
const uid = () => randomBytes(12).toString('hex')
const record = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const bounded = (v: unknown, limit: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= limit
const heroId = (v: unknown): v is HeroId => typeof v === 'string' && HERO_IDS.includes(v as HeroId)
const fail = (p: Peer, message: string) => p.socket.send({ t: 'error', message })
const randomHero = () => HERO_IDS[randomInt(HERO_IDS.length)]
const freeTeam = (r: Room): Team => {
  const humans = r.players.filter(p => !p.bot)
  return humans.filter(p => p.team === 0).length <= humans.length / 2 ? 0 : 1
}

function addBots(room: Room) {
  while (room.players.length < capacity(room.mode)) {
    const team = room.players.filter(p => !p.team).length <= room.players.length / 2 ? 0 : 1
    const pool = HERO_IDS.filter(h => !room.players.some(p => p.team === team && p.hero === h))
    const name = BOT_NAMES.find(n => !room.players.some(p => p.name === n))!
    room.players.push({ id: uid(), name, hero: pool[randomInt(pool.length)],
      team, bot: true, ready: true, online: true })
  }
}

/** Copy only recognized inputs. No authority-bearing field is passed through. */
function parseCommand(peer: Peer, packet: Record<string, unknown>, mode: Mode, now: number): Command | undefined {
  switch (packet.t) {
    case 'input': {
      const i = packet.input
      if (!record(i) || !bounded(i.seq, 0x7fffffff) || !Number.isInteger(i.seq) || i.seq <= peer.seq ||
          !bounded(i.x, 1) || !bounded(i.y, 1) || !bounded(i.angle, Math.PI * 4) ||
          typeof i.attack !== 'boolean') return
      const len = Math.max(1, Math.hypot(i.x, i.y))
      const input: Input = { seq: i.seq, x: i.x / len, y: i.y / len, angle: i.angle, attack: i.attack }
      if (typeof i.cast === 'string' && CASTS.includes(i.cast)) input.cast = i.cast as Input['cast']
      if (bounded(i.distance, 10_000)) input.distance = Math.max(0, i.distance)
      peer.seq = input.seq
      return { t: 'input', input }
    }
    case 'ping': {
      const map = MAPS[mode]
      if (now - peer.lastPing < 800 || !bounded(packet.x, map.width) || packet.x < 0 ||
          !bounded(packet.y, map.height) || packet.y < 0) return
      peer.lastPing = now
      return { t: 'ping', x: packet.x, y: packet.y }
    }
    case 'sell':
    case 'buy':
      if (typeof packet.item === 'string' && packet.item.length <= 48) return { t: packet.t, item: packet.item }
      return
    case 'upgrade':
      if (bounded(packet.slot, 3) && Number.isInteger(packet.slot) && packet.slot >= 0)
        return { t: 'upgrade', slot: packet.slot }
  }
}

function compress(frame: Frame) {
  // The simulation retains full precision. Only the view is quantized.
  const json = JSON.stringify(frame, (_key, value) =>
    typeof value === 'number' && !Number.isInteger(value) ? Math.round(value * 1000) / 1000 : value)
  return gzipSync(json, { level: 1 })
}

/** One authority per matchmaking process. The public queue has no knowledge
 * of invite-only rooms. A dropped connection releases no seat until expiry. */
export class Hall {
  private rooms = new Map<string, Room>()
  private guests = new Map<string, Guest>()
  private tokens = new Map<string, Guest>()
  private peers = new Set<Peer>()
  private nextSweep = 0

  accept(socket: Channel): Connection {
    const peer: Peer = { socket, last: Date.now(), credit: 100, actions: 20, seq: -1, lastPing: 0 }
    this.peers.add(peer)
    return {
      receive: packet => {
        if (!this.peers.has(peer) || !record(packet)) return
        const now = Date.now(), elapsed = Math.max(0, now - peer.last)
        peer.last = now
        peer.credit = Math.min(100, peer.credit + elapsed * 0.08) - 1
        peer.actions = Math.min(20, peer.actions + elapsed * 0.008)
        if (peer.credit < -20) {
          this.disconnect(peer)
          return socket.close()
        }
        if (peer.credit < 0) return
        if (packet.t !== 'input' && packet.t !== 'leave' && packet.t !== 'heartbeat') {
          if (peer.actions < 1) return
          peer.actions--
        }
        if (!peer.guest) {
          if (packet.t !== 'hello') return socket.close()
          this.authenticate(peer, packet.token, packet.resume === true)
        } else if (packet.t === 'heartbeat' && bounded(packet.at, Number.MAX_SAFE_INTEGER)) {
          socket.send({ t: 'echo', at: packet.at })
        } else {
          this.handle(peer, peer.guest, packet, now)
        }
      },
      disconnected: () => this.disconnect(peer)
    }
  }

  private authenticate(peer: Peer, token: unknown, resume: boolean) {
    let guest = typeof token === 'string' ? this.tokens.get(token) : undefined
    if (guest && !guest.peer && guest.expires <= Date.now()) {
      this.expire(guest)
      guest = undefined
    }
    // A new tab can inherit a copy of the opener's sessionStorage. Give it its
    // own seat instead of terminating a still-connected player.
    if (guest?.peer && !resume) guest = undefined
    if (!guest) {
      guest = { id: uid(), token: randomBytes(32).toString('base64url'), expires: Infinity }
      this.guests.set(guest.id, guest)
      this.tokens.set(guest.token, guest)
    } else if (guest.peer) {
      const old = guest.peer
      this.peers.delete(old)
      old.socket.send({ t: 'replaced' })
      old.socket.close()
    }
    guest.peer = peer
    guest.expires = Infinity
    peer.guest = guest
    const room = guest.room
    peer.socket.send({ t: 'session', id: guest.id, token: guest.token, resumed: !!room })
    if (!room) return
    const player = room.players.find(p => p.id === guest.id)!
    player.online = true
    room.game?.setBot(guest.id, false)
    if (room.phase === 'ended') this.snapshot(room, guest)
    this.publish(room)
    if (room.phase === 'playing') this.snapshot(room, guest)
  }

  private disconnect(peer: Peer) {
    this.peers.delete(peer)
    const g = peer.guest
    if (!g || g.peer !== peer) return
    g.peer = undefined
    const room = g.room
    g.expires = Date.now() + (room?.phase === 'playing' ? 90_000 : 30_000)
    if (!room) return
    const player = room.players.find(p => p.id === g.id)!
    player.online = player.ready = false
    room.game?.setBot(g.id, true)
    this.publish(room)
  }

  private remove(g: Guest) {
    const room = g.room
    if (!room) return
    g.room = undefined
    if (room.phase === 'playing') {
      // Explicitly abandoned seats stay AI-controlled for the rest of the match.
      const p = room.players.find(p => p.id === g.id)!
      p.bot = p.online = p.ready = true
      room.game!.setBot(p.id, true)
    } else room.players = room.players.filter(p => p.id !== g.id)
    if (!room.players.some(p => !p.bot)) this.rooms.delete(room.code)
    else this.publish(room)
  }

  private expire(g: Guest) {
    this.remove(g)
    this.guests.delete(g.id)
    this.tokens.delete(g.token)
  }

  private enter(peer: Peer, guest: Guest, packet: Record<string, unknown>) {
    if (guest.room) return fail(peer, 'Leave your current room first.')
    const { mode, kind, code } = packet
    const name = typeof packet.name === 'string' ? packet.name.trim().replace(/ +/g, ' ') : ''
    if (!/^[\p{L}\p{N} _-]{1,18}$/u.test(name)) return fail(peer, 'Use 1–18 letters, digits, spaces, _ or -.')
    let room: Room | undefined
    if (kind === 'join') {
      room = typeof code === 'string' ? this.rooms.get(code.trim().toUpperCase()) : undefined
      if (!room || room.kind === 'practice') return fail(peer, 'Room not found. Check the invite code.')
      if (room.phase !== 'lobby') return fail(peer, 'That match has already started.')
      if (room.players.filter(p => !p.bot).length >= capacity(room.mode)) return fail(peer, 'That room is full.')
    } else {
      if (mode !== 'duel' && mode !== 'kingdom') return fail(peer, 'Choose a battleground.')
      if (kind !== 'private' && kind !== 'public' && kind !== 'practice') return fail(peer, 'Choose a queue.')
      if (kind === 'public') {
        room = Array.from(this.rooms.values()).find(r =>
          r.mode === mode && r.kind === 'public' && r.phase === 'lobby' &&
          r.players.some(p => p.online && !p.bot) &&
          r.players.filter(p => !p.bot).length < capacity(mode))
      }
      if (!room) {
        let id
        do { id = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('') }
        while (this.rooms.has(id))
        room = { mode, kind, code: id, host: guest.id, phase: 'lobby', players: [], step: 0 }
        this.rooms.set(id, room)
      }
    }
    const team = freeTeam(room)
    if (room.players.filter(p => p.team === team).length >= capacity(room.mode) / 2) {
      const bot = room.players.findIndex(p => p.bot && p.team === team)
      if (bot < 0) return fail(peer, 'That team is full.')
      room.players.splice(bot, 1)
    }
    guest.room = room
    room.players.push({ id: guest.id, team, name, bot: false, online: true, ready: false,
      hero: heroId(packet.hero) ? packet.hero : 'vanguard' })
    if (room.kind === 'practice') addBots(room)
    this.publish(room)
  }

  private handle(peer: Peer, guest: Guest, packet: Record<string, unknown>, now: number) {
    if (packet.t === 'enter') return this.enter(peer, guest, packet)
    if (packet.t === 'leave') {
      this.remove(guest)
      return peer.socket.send({ t: 'left' })
    }
    const room = guest.room
    if (!room) return
    if (room.phase === 'playing') {
      const cmd = parseCommand(peer, packet, room.mode, now)
      if (cmd) room.game!.command(guest.id, cmd)
      return
    }
    if (room.phase === 'ended') {
      if (packet.t !== 'rematch') return
      room.game = undefined
      room.phase = 'lobby'
      for (const p of room.players) {
        p.ready = p.bot
        // A departed human may return by invite. A former seat must never
        // collide with that guest's ID in this or another room.
        if (p.bot) p.id = uid()
      }
      return this.publish(room)
    }
    const p = room.players.find(p => p.id === guest.id)!
    switch (packet.t) {
      case 'hero':
        if (packet.hero === 'random') p.hero = randomHero()
        else if (heroId(packet.hero)) p.hero = packet.hero
        else return fail(peer, 'Unknown hero.')
        p.ready = false
        break
      case 'team': {
        if ((packet.team !== 0 && packet.team !== 1) || packet.team === p.team) return
        const other = room.players.filter(v => v.team === packet.team)
        if (other.length >= capacity(room.mode) / 2) {
          const swap = other.find(v => v.bot)
          if (!swap) return fail(peer, 'That team is full.')
          swap.team = p.team
        }
        p.team = packet.team
        p.ready = false
        break
      }
      case 'ready':
        if (typeof packet.ready !== 'boolean') return
        p.ready = packet.ready
        break
      case 'fill':
        if (guest.id !== room.host) return fail(peer, 'Only the host can change AI slots.')
        if (room.kind === 'practice') return
        if (room.players.some(v => v.bot)) room.players = room.players.filter(v => !v.bot)
        else addBots(room)
        break
      default: return
    }
    if (room.players.length === capacity(room.mode) && room.players.every(v => v.ready && v.online)) {
      room.phase = 'playing'
      room.step = 0
      room.game = new Sim(room.mode, room.players.map(v => ({ ...v })))
      for (const p of room.players) {
        if (p.bot) continue
        const member = this.guests.get(p.id)
        if (member?.peer) member.peer.seq = -1
      }
    }
    this.publish(room)
  }

  private publish(room: Room) {
    if (!room.players.some(p => p.id === room.host && p.online && !p.bot)) {
      room.host = room.players.find(p => !p.bot && p.online)?.id ?? room.players.find(p => !p.bot)?.id ?? ''
    }
    const { code, mode, players, kind, host, phase } = room
    const lobby: Lobby = { code, mode, players, kind, host, phase }
    for (const p of players) {
      if (!p.bot) this.guests.get(p.id)?.peer?.socket.send({ t: 'state', lobby })
    }
  }

  private snapshot(room: Room, guest: Guest) {
    // Never cache a global view: each packet has a private self and a fog mask.
    guest.peer?.socket.frame(compress(room.game!.frame(guest.id)), room.game!.winner !== null)
  }

  tick(now: number, broadcast = true) {
    if (now >= this.nextSweep) {
      this.nextSweep = now + 1000
      for (const peer of this.peers) {
        if (now - peer.last > (peer.guest ? 80_000 : 6_000)) {
          this.disconnect(peer)
          peer.socket.close()
        }
      }
      for (const g of this.guests.values()) if (g.expires <= now) this.expire(g)
    }
    for (const room of this.rooms.values()) {
      if (room.phase !== 'playing') continue
      const game = room.game!
      game.tick()
      if ((++room.step % 2 === 0 && broadcast) || game.winner !== null) {
        for (const p of room.players) {
          if (p.online && !p.bot) this.snapshot(room, this.guests.get(p.id)!)
        }
      }
      if (game.winner !== null) {
        room.phase = 'ended'
        this.publish(room)
      }
    }
  }
}
