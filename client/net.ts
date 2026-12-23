type Packet = Record<string, any>
type Link = { send: (packet: Packet) => void, close: () => void }
const SESSION = 'runebound.guest.v1'

function readSession() {
  try { return sessionStorage.getItem(SESSION) ?? '' }
  catch { return '' } // In-memory only if storage has been disabled.
}

async function decode(bytes: Uint8Array) {
  const stream = new Blob([Uint8Array.from(bytes)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}

/** Single connection for lobby, world and rematches. Only initial queue requests
 * survive connection setup. Never replay inputs or purchases after a drop. */
export class Net {
  id = ''
  latency = 0
  private receive: (message: any) => void
  private base: string
  private token = readSession()
  private attempt = 0
  private active = false
  private online = false
  private link?: Link
  private queued?: Packet
  private retry?: ReturnType<typeof setTimeout>
  private heartbeat?: ReturnType<typeof setInterval>
  private watchdog?: ReturnType<typeof setTimeout>
  private retryDelay = 400

  constructor(receive: (message: any) => void, origin = location.origin) {
    this.receive = receive
    this.base = origin
  }

  connect() {
    if (this.active) return
    this.active = true
    this.open()
  }

  private async open() {
    const key = ++this.attempt
    const current = () => key === this.attempt && this.active
    const lost = () => {
      if (!current()) return
      this.reset()
      this.receive({ t: 'status', status: 'reconnecting' })
      this.retry = setTimeout(() => this.open(), this.retryDelay + Math.random() * 200)
      this.retryDelay = Math.min(5000, this.retryDelay * 1.65)
    }
    const reload = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'reload'
    const hello = () => this.link?.send({ t: 'hello', token: this.token, resume: reload || !!this.id })
    this.receive({ t: 'status', status: this.id ? 'reconnecting' : 'connecting' })
    this.watchdog = setTimeout(lost, 12_000)
    let lastPacket = performance.now()
    // Messages share one ordered dispatch queue. In particular the last binary
    // snapshot must finish inflating before rendering a post-match state.
    let pending = Promise.resolve()
    const deliver = (data: Packet | Uint8Array) => {
      if (!current()) return
      lastPacket = performance.now()
      pending = pending.then(async () => {
        if (!current()) return
        if (data instanceof Uint8Array) {
          const frame = await decode(data)
          if (current()) this.receive({ t: 'frame', frame })
          return
        }
        if (data.t === 'session') {
          clearTimeout(this.watchdog)
          const expired = !!this.id && this.id !== data.id
          this.id = data.id
          this.token = data.token
          try { sessionStorage.setItem(SESSION, this.token) } catch { /* memory only */ }
          this.online = true
          this.retryDelay = 400
          const pulse = () => {
            if (performance.now() - lastPacket > 18_000) return lost()
            this.send({ t: 'heartbeat', at: performance.now() })
          }
          this.heartbeat = setInterval(pulse, 2500)
          pulse()
          this.receive({ t: 'session', id: this.id, resumed: data.resumed })
          this.receive({ t: 'status', status: 'online' })
          if (expired) this.receive({ t: 'left' })
          if (this.queued && !data.resumed) this.send(this.queued)
          this.queued = undefined
        } else if (data.t === 'replaced') {
          this.close()
          this.receive({ t: 'error', message: 'Session opened in another tab. Reload to join again.' })
        } else if (data.t === 'echo') {
          this.latency = Math.max(0, Math.round(performance.now() - data.at))
        } else this.receive(data)
      }).catch(error => console.error('RUNEBOUND message failed', error))
    }
    try {
      const response = await fetch(this.base + '/api/network', {
        cache: 'no-store', signal: AbortSignal.timeout(8000)
      })
      if (!response.ok) throw Error('Network configuration unavailable')
      const { transport } = await response.json()
      if (!current()) return
      const url = this.base.replace(/^http/, 'ws')
      if (transport === 'colyseus') {
        const { Client } = await import('colyseus.js')
        if (!current()) return
        const room = await new Client(url).joinOrCreate('runebound')
        if (!current()) { void room.leave(); return }
        this.link = { send: packet => room.send('c', packet), close: () => { void room.leave() } }
        room.onLeave(lost)
        room.onError(lost)
        room.onMessage('s', deliver)
        room.onMessage('f', (bytes: Uint8Array) => deliver(new Uint8Array(bytes)))
        hello()
      } else if (transport === 'websocket') {
        const ws = new WebSocket(url + '/socket')
        ws.binaryType = 'arraybuffer'
        this.link = {
          send: packet => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(packet)) },
          close: () => ws.close()
        }
        ws.onopen = hello
        ws.onmessage = event => deliver(typeof event.data === 'string'
          ? JSON.parse(event.data) : new Uint8Array(event.data))
        ws.onclose = ws.onerror = lost
      } else lost()
    } catch { lost() }
  }

  send(message: Packet) {
    if (this.online) this.link?.send(message)
    else if (message.t === 'enter') this.queued = message
    else if (message.t === 'leave') this.queued = undefined
  }

  private reset() {
    this.attempt++
    this.online = false
    clearTimeout(this.retry)
    clearTimeout(this.watchdog)
    clearInterval(this.heartbeat)
    this.link?.close()
    this.link = undefined
  }

  close() {
    this.active = false
    this.queued = undefined
    this.reset()
  }
}
