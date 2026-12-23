import type { RequestListener } from 'node:http'
import { performance } from 'node:perf_hooks'
import { Hall } from './rooms.ts'
import { listen, transportType } from './transport.ts'
import type { ServiceOptions } from './transport.ts'

export async function start(options: Partial<ServiceOptions> = {}, handler?: RequestListener) {
  const hall = new Hall()
  const config: ServiceOptions = {
    type: options.type ?? transportType(),
    host: options.host ?? process.env.HOST ?? '127.0.0.1',
    port: options.port ?? Number(process.env.PORT ?? 2567),
    origin: options.origin ?? process.env.ORIGIN ?? process.env.RENDER_EXTERNAL_URL
  }
  const { port, stop } = await listen(config, handler ?? (await import('./static.ts')).serve,
    channel => hall.accept(channel))
  // Bounded catch-up: fixed simulation delta even after a Node GC pause. Never
  // trust client timestamps, render frequency, or input count to advance time.
  const step = 1000 / 30
  let last = performance.now(), owed = 0
  const clock = setInterval(() => {
    const now = performance.now()
    owed = Math.min(5 * step, owed + now - last)
    last = now
    while (owed >= step) {
      hall.tick(Date.now())
      owed -= step
    }
  }, 8)
  return {
    host: config.host, port, transport: config.type,
    async stop() { clearInterval(clock); await stop() }
  }
}

if (import.meta.main) {
  const game = await start()
  console.log('RUNEBOUND | http://' + game.host + ':' + game.port + ' | ' + game.transport)
  let closing = false
  const close = async () => {
    if (closing) return
    closing = true
    await game.stop()
  }
  process.once('SIGINT', close)
  process.once('SIGTERM', close)
}
