import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import type { IncomingMessage, RequestListener } from 'node:http'
import type { Socket } from 'node:net'
import { performance } from 'node:perf_hooks'

export interface Channel {
  send(packet: object): void
  frame(packet: Buffer, final: boolean): void
  close(): void
}
export interface Connection {
  receive(packet: unknown): void
  disconnected(): void
}
export type Accept = (channel: Channel) => Connection
export type Transport = 'websocket' | 'colyseus'
const require = createRequire(import.meta.url)
const MAX_PAYLOAD = 2048
const MAX_BACKLOG = 128 * 1024

/** Deliberately opt in to the fallback on an installed server. A local source checkout
 * can run with just the bundled WebSocket module, without a package registry. */
export function transportType(): Transport {
  if (process.env.TRANSPORT === 'websocket' || process.env.TRANSPORT === 'colyseus') {
    return process.env.TRANSPORT
  }
  if (process.env.TRANSPORT) throw Error('Unknown TRANSPORT, expected colyseus or websocket')
  try { require.resolve('@colyseus/core'); return 'colyseus' }
  catch { return 'websocket' }
}

function handshakeFilter(origin?: ServiceOptions['origin']) {
  const attempts = new Map<string, { since: number, count: number }>()
  const fixed = typeof origin === 'string' && origin ? new URL(origin).origin : undefined
  return (request: IncomingMessage) => {
    const { headers, socket } = request
    const allowed = typeof origin === 'function' ? origin() : fixed
    if (headers.origin && headers.origin !== (allowed ?? 'http://' + headers.host)) return false
    const addr = socket.remoteAddress ?? ''
    const now = performance.now()
    let entry = attempts.get(addr)
    if (!entry || now - entry.since > 60_000) {
      if (attempts.size > 4096) {
        for (const [key, value] of attempts) if (now - value.since > 60_000) attempts.delete(key)
        if (attempts.size > 4096) return false
      }
      attempts.set(addr, entry = { since: now, count: 0 })
    }
    return ++entry.count <= 120
  }
}

export interface ServiceOptions {
  type: Transport
  host: string
  port: number
  origin?: string | (()=>string)
}

export async function listen(options: ServiceOptions, serve: RequestListener, accept: Accept) {
  const { type, host, port, origin } = options
  const allow = handshakeFilter(origin)
  const server = createServer((req, res) => {
    if (req.url === '/api/network' || req.url === '/healthz') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      res.end(JSON.stringify({ status: 'ok', transport: type }))
      return
    }
    serve(req, res)
  })
  let stop: () => Promise<void>

  if (type === 'colyseus') {
    const { Server, Room } = await import('@colyseus/core')
    const { WebSocketTransport } = await import('@colyseus/ws-transport')
    const game = new Server({
      transport: new WebSocketTransport({
        server, maxPayload: MAX_PAYLOAD,
        verifyClient: (info: { req: IncomingMessage }) => allow(info.req)
      }),
      gracefullyShutdown: false,
    })
    // Connections enter a Colyseus gateway room. Match seats live independently
    // in the Hall so reconnecting clients need no transferable room credentials.
    // Frames are team-specific and must never broadcast as global schema state.
    class Gateway extends Room {
      peers = new Map<string, Connection>()
      onCreate() {
        this.maxClients = 128
        this.onMessage('c', (client, packet) => this.peers.get(client.sessionId)?.receive(packet))
      }
      onJoin(client: import('@colyseus/core').Client) {
        const peer = accept({
          send: packet => client.send('s', packet),
          frame: (bytes, final) => {
            const ws = client.ref as { bufferedAmount?: number } | undefined
            if (final || (ws?.bufferedAmount ?? 0) < MAX_BACKLOG) client.sendBytes('f', bytes)
          },
          close: () => client.leave(4000)
        })
        this.peers.set(client.sessionId, peer)
      }
      onLeave(client: import('@colyseus/core').Client) {
        this.peers.get(client.sessionId)?.disconnected()
        this.peers.delete(client.sessionId)
      }
    }
    game.define('runebound', Gateway)
    await game.listen(port, host)
    stop = async () => { await game.gracefullyShutdown(false) }
  } else {
    const WebSocket = require('faye-websocket')
    const sockets = new Set<Socket>()
    server.on('upgrade', (request, stream, head) => {
      const socket = stream as Socket
      if (request.url !== '/socket' || !WebSocket.isWebSocket(request) ||
          request.headers['sec-websocket-version'] !== '13' || !allow(request)) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n')
        return
      }
      socket.setNoDelay(true)
      sockets.add(socket)
      socket.once('close', () => sockets.delete(socket))
      const ws = new WebSocket(request, socket, head, [], { maxLength: MAX_PAYLOAD })
      const peer = accept({
        send: packet => ws.send(JSON.stringify(packet)),
        frame: (bytes, final) => { if (final || socket.writableLength < MAX_BACKLOG) ws.send(bytes) },
        close: () => ws.close(4000),
      })
      ws.on('message', (event: { data: unknown }) => {
        if (typeof event.data !== 'string') return ws.close(4001)
        let packet
        try { packet = JSON.parse(event.data) }
        catch { return ws.close(4001) }
        peer.receive(packet)
      })
      ws.on('error', () => socket.destroy())
      ws.on('close', () => peer.disconnected())
    })
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, host, () => { server.off('error', reject); resolve() })
    })
    stop = async () => {
      for (const socket of sockets) socket.destroy()
      await new Promise<void>(resolve => server.close(() => resolve()))
    }
  }
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw Error('Expected a TCP listener')
  return { port: addr.port, stop }
}
