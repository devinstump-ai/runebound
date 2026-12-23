import { after, before, test } from 'node:test'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { Net } from '../client/net.ts'
import { start } from '../server/index.ts'
import { Hall } from '../server/rooms.ts'
import { testHost } from './host.ts'
import type { Lobby, Frame, HeroId, Mode } from '../shared/types.ts'

const serve = (_req: unknown, res: { end(): void }) => res.end()
let host: Awaited<ReturnType<typeof testHost>>
before(async () => { host = await testHost(1, 0, serve) })
after(async () => { await host?.stop() })

async function until(predicate: () => unknown, description: string, timeout = 5000) {
  const end = Date.now() + timeout
  while (!predicate()) {
    if (Date.now() > end) assert.fail('Timed out waiting for ' + description)
    await delay(10)
  }
}

/** Each probe has its own real socket, guest credential, heartbeat and decoder. */
class Probe {
  net: Net
  lobby?: Lobby
  frame?: Frame
  online = false
  error = ''
  received = 0
  seq = 0
  constructor(t: TestContext, origin: string) {
    this.net = new Net(m => {
      if (m.t === 'status') this.online = m.status === 'online'
      if (m.t === 'state') this.lobby = m.lobby
      if (m.t === 'left') this.lobby = undefined
      if (m.t === 'frame') { this.frame = m.frame; this.received++ }
      if (m.t === 'error') this.error = m.message
    }, origin)
    this.net.connect()
    t.after(() => this.net.close())
  }
  get id() { return this.net.id }
  get phase() { return this.lobby?.phase }
  get self() { return this.frame?.units.find(u => u.id === this.id) }
  send(t: string, params: Record<string, unknown> = {}) { this.net.send({ t, ...params }) }
  enter(kind: string, mode: Mode, name: string, hero: HeroId, code?: string) {
    this.send('enter', { kind, mode, name, hero, code })
  }
  move(x: number, attack: boolean, cast?: string) {
    this.send('input', { input: { x, y: 0, attack, cast, angle: 0, seq: ++this.seq } })
  }
}

async function clients(t: TestContext, count: number, origin = host.origin) {
  const probes = Array.from({ length: count }, () => new Probe(t, origin))
  await until(() => probes.every(p => p.online), 'guest authentication')
  assert.equal(new Set(probes.map(p => p.id)).size, count)
  return probes
}

test('only secret guest credentials reclaim a seat, and an abandoned room expires', () => {
  const hall = new Hall()
  const seat = (token = '') => {
    const messages: { t: string, token?: string, id?: string, lobby?: Lobby, message?: string }[] = []
    const link = hall.accept({
      send: message => messages.push(structuredClone(message) as (typeof messages)[number]),
      frame: () => assert.fail('A lobby has no game snapshots'),
      close() {}
    })
    link.receive({ t: 'hello', token })
    return { ...link, session: messages[0], messages }
  }
  const owner = seat()
  assert.ok(owner.session.token && owner.session.token.length > 40)
  owner.receive({ t: 'enter', name: 'Archer', mode: 'duel', kind: 'private' })
  const room = owner.messages.at(-1)!.lobby!
  assert.equal(JSON.stringify(room).includes(owner.session.token), false)
  owner.disconnected()
  const visitor = seat(owner.session.id)
  assert.notEqual(visitor.session.id, owner.session.id)
  assert.equal(visitor.messages.some(v => v.lobby), false)
  const reconnect = seat(owner.session.token)
  assert.equal(reconnect.session.id, owner.session.id)
  assert.equal(reconnect.messages.at(-1)?.lobby?.code, room.code)
  reconnect.disconnected()
  hall.tick(Date.now() + 32_000)
  visitor.receive({ t: 'enter', code: room.code, kind: 'join', name: 'Harrow' })
  assert.match(visitor.messages.at(-1)!.message ?? '', /not found/i)
  assert.notEqual(seat(owner.session.token).session.id, owner.session.id)
})

test('a burst over the transport budget drops only the offending peer', () => {
  const hall = new Hall()
  let closed = 0
  let replies = 0
  const open = () => hall.accept({ send() { replies++ }, frame() {}, close() { closed++ } })
  const normal = open(), flood = open()
  normal.receive({ t: 'hello' })
  flood.receive({ t: 'hello' })
  for (let i = 0; i < 300; i++) flood.receive({ t: 'heartbeat', at: i })
  assert.equal(closed, 1)
  const before = replies
  normal.receive({ t: 'heartbeat', at: 0 })
  assert.equal(replies, before + 1)
})

test('production listener, status route and fixed-step practice room', async t => {
  const app = await start({ port: 0, host: '127.0.0.1', type: 'websocket' }, serve)
  const origin = 'http://127.0.0.1:' + app.port
  try {
    const result = await fetch(origin + '/healthz')
    assert.equal(result.status, 200)
    assert.equal((await result.json()).transport, 'websocket')
    const [a] = await clients(t, 1, origin)
    a.enter('practice', 'duel', 'Rune', 'ranger')
    await until(() => a.phase === 'lobby', 'practice lobby')
    assert.equal(a.lobby?.players.filter(p => p.bot).length, 1)
    a.send('ready', { ready: true })
    await until(() => a.received >= 3, 'server frames')
    assert.ok(a.frame!.time >= 0.19)
    assert.equal(a.frame!.scores.length, 2)
    a.net.close()
  } finally { await app.stop() }
})

test('private duel checks invite, controls, shields, economy and same-seat reconnection', async t => {
  const [a, b] = await clients(t, 2)
  a.enter('private', 'duel', 'Vesper', 'vanguard')
  await until(() => a.phase === 'lobby', 'private lobby')
  b.enter('join', 'kingdom', 'Briar', 'warden', '000000')
  await until(() => b.error, 'invalid invite response')
  assert.match(b.error, /not found/i)
  b.enter('join', 'kingdom', 'Briar', 'warden', a.lobby!.code.toLowerCase())
  await until(() => a.lobby?.players.length === 2 && b.phase === 'lobby', 'invite admission')
  assert.equal(b.lobby?.mode, 'duel')
  a.send('ready', { ready: true })
  await until(() => b.lobby?.players.find(p => p.id === a.id)?.ready, 'visible ready check')
  assert.equal(b.phase, 'lobby')
  b.send('ready', { ready: true })
  await until(() => a.frame && b.frame, 'first snapshots')
  assert.equal(a.self?.level, 3)
  const beforeGold = a.frame!.self.gold
  a.send('buy', { item: 'dirk', cost: -1000000, gold: 1e8 })
  a.send('buy', { item: 'crown' })
  a.send('upgrade', { slot: 0 })
  await until(() => a.frame?.self.items.includes('dirk') && a.frame.self.ranks[0] === 2, 'valid purchases')
  assert.deepEqual(a.frame?.self.items, ['dirk'])
  assert.ok(a.frame!.self.gold < beforeGold)
  a.send('sell', { item: 'dirk' })
  await until(() => !a.frame?.self.items.length, 'sale')
  assert.ok(a.frame!.self.gold < beforeGold)
  const x = a.self!.x
  a.move(1, false, 'e')
  await until(() => a.frame?.self.seq === 1 && b.frame?.units.some(u =>
    u.id === a.id && u.x > x && u.shield), 'shield and movement on peer')
  assert.ok(a.frame!.self.cd[1] > 0)
  a.send('input', { input: { seq: 2, x: 9999, y: 0, angle: 0, attack: false } })
  a.send('input', { input: { seq: 0, x: -1, y: 0, angle: 0, attack: false } })
  a.send('win', { winner: 0 })
  await delay(200)
  assert.equal(a.frame!.self.seq, 1)
  assert.equal(a.frame!.winner, null)
  assert.ok(a.self!.x - x < 100)
  const id = b.id
  b.net.close()
  await until(() => a.lobby?.players.find(p => p.id === id)?.online === false, 'bot takeover')
  const last = b.received
  b.net.connect()
  await until(() => b.received > last && a.lobby?.players.find(p => p.id === id)?.online, 'resumed snapshots')
  assert.equal(b.id, id)
  assert.equal(b.self?.hero, 'warden')
  b.send('leave')
  await until(() => !b.lobby && a.lobby?.players.some(p => p.bot), 'abandoned seat assigned to AI')
  a.send('leave')
  await until(() => !a.lobby, 'room disposal')
})

test('public 3v3 serves six simultaneous guests with fog-filtered state', async t => {
  const heroes: HeroId[] = ['ranger', 'arcanist', 'shade', 'warden', 'berserker', 'vanguard']
  const group = await clients(t, 6)
  group.forEach((c, i) => c.enter('public', 'kingdom', 'Player ' + i, heroes[i]))
  await until(() => group.every(c => c.lobby?.players.length === 6), 'six players in the public queue')
  assert.equal(new Set(group.map(c => c.lobby?.code)).size, 1)
  const roster = group[0].lobby!.players
  assert.equal(roster.filter(p => p.team === 0).length, 3)
  assert.equal(roster.filter(p => p.team === 1).length, 3)
  assert.equal(roster.some(p => p.bot), false)
  group.forEach(c => c.send('ready', { ready: true }))
  await until(() => group.every(c => c.received), 'six frame streams')
  for (const c of group) {
    assert.equal(c.frame?.scores.length, 6)
    assert.equal(c.self?.level, 1)
    assert.equal(c.frame?.units.some(u => u.kind === 'hero' && u.team !== c.self?.team), false)
    c.move(c.self?.team === 0 ? 1 : -1, true, 'q')
  }
  await until(() => group.every(c => c.frame?.self.seq === 1), 'all client inputs acknowledged')
  group[0].send('ping', { x: 1673, y: 1193 })
  const sameSide = group.filter(c => c.self?.team === group[0].self?.team)
  const otherSide = group.filter(c => c.self?.team !== group[0].self?.team)
  await until(() => sameSide.every(c => c.frame?.effects.some(e => e.kind === 'ping')), 'team map ping')
  assert.ok(otherSide.every(c => !c.frame?.effects.some(e => e.kind === 'ping')))
  host.setSpeed(100)
  try {
    await until(() => group.every(c => c.phase === 'ended'), 'six clients observing the core fall', 45_000)
  } finally { host.setSpeed(1) }
  const winner = group[0].frame!.winner
  assert.notEqual(winner, null)
  for (const c of group) {
    assert.equal(c.frame?.winner, winner)
    assert.equal(c.frame?.units.filter(u => u.kind === 'core').length, 1)
    assert.deepEqual(c.frame?.scores, group[0].frame?.scores)
  }
  t.diagnostic('Kingdom core fell at ' + group[0].frame!.time + ' match seconds. Winner ' + winner)
  group.forEach(c => c.send('leave'))
  await until(() => group.every(c => !c.lobby), 'six guests leaving')
})

test('private kingdom supports host-only AI fill and competing human teams', async t => {
  const [a, b] = await clients(t, 2)
  a.enter('private', 'kingdom', 'Sable', 'ranger')
  await until(() => a.phase === 'lobby', 'private room')
  b.enter('join', 'kingdom', 'Night', 'shade', a.lobby!.code)
  await until(() => b.phase === 'lobby', 'join')
  b.send('fill')
  await until(() => b.error, 'host role check')
  assert.match(b.error, /host/i)
  a.send('fill')
  await until(() => b.lobby?.players.filter(p => p.bot).length === 4, 'AI seats')
  a.send('ready', { ready: true })
  b.send('ready', { ready: true })
  await until(() => a.received >= 5 && b.received >= 5, 'mixed match')
  assert.ok(a.frame?.units.some(u => u.kind === 'hero' && u.id !== a.id && u.moving))
  a.send('leave')
  b.send('leave')
  await until(() => !a.lobby && !b.lobby, 'mixed room disposal')
})

test('a core falls in a full socket duel and both clients can rematch from scratch', async t => {
  const [a, b] = await clients(t, 2)
  a.enter('public', 'duel', 'Archer', 'ranger')
  await until(() => a.phase === 'lobby', 'public room')
  b.enter('public', 'duel', 'Guard', 'vanguard')
  await until(() => b.lobby?.players.length === 2, 'duel pair')
  a.send('ready', { ready: true })
  b.send('ready', { ready: true })
  await until(() => a.frame && b.frame, 'starting equipment window')
  a.send('buy', { item: 'hook' })
  b.send('buy', { item: 'mail' })
  await until(() => a.frame?.self.items.includes('hook') && b.frame?.self.items.includes('mail'), 'both purchases')
  const gameInput = setInterval(() => {
    a.move(1, true, a.seq % 3 === 0 ? 'q' : undefined)
    b.send('input', { input: { seq: ++b.seq, x: -1, y: 0, angle: Math.PI, attack: true } })
  }, 60)
  host.setSpeed(80)
  try {
    await until(() => a.phase === 'ended' && b.phase === 'ended', 'core destruction on both connections', 30_000)
  } finally {
    clearInterval(gameInput)
    host.setSpeed(1)
  }
  const result = a.frame!
  assert.notEqual(result.winner, null)
  assert.equal(b.frame?.winner, result.winner)
  assert.equal(b.frame?.time, result.time)
  assert.equal(result.units.filter(u => u.kind === 'core').length, 1)
  assert.ok(result.scores.some(s => s.damage > 0))
  assert.deepEqual(result.scores, b.frame?.scores)
  t.diagnostic('Duel ended by core destruction at ' + result.time + ' match seconds. Winner ' + result.winner)
  a.send('rematch')
  await until(() => a.phase === 'lobby' && b.phase === 'lobby', 'rematch lobby')
  assert.ok(a.lobby?.players.every(p => !p.ready))
  a.send('ready', { ready: true })
  b.send('ready', { ready: true })
  await until(() => a.phase === 'playing' && b.phase === 'playing' && a.frame?.winner === null, 'rematch frames')
  assert.equal(a.frame?.self.items.length, 0)
  assert.equal(a.self?.level, 3)
  assert.equal(a.frame?.scores.some(s => s.damage > 0), false)
  assert.equal(a.frame?.units.filter(u => u.kind === 'core').length, 2)
})
