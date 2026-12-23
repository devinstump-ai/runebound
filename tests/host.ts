/** Local QA only. Production never reads TEST_SPEED or exposes a clock control.
 * Every step uses the ordinary Hall and Sim. At higher speeds intermediate
 * snapshots are omitted to keep the bandwidth and decoding load manageable. */
import type { RequestListener } from 'node:http'
import { Hall } from '../server/rooms.ts'
import { listen, transportType } from '../server/transport.ts'

export async function testHost(speed: number, port: number, serve: RequestListener) {
  function setSpeed(n: number) {
    if (!Number.isInteger(n) || n < 1 || n > 100) throw Error('TEST_SPEED must be an integer from 1–100')
    speed = n
  }
  setSpeed(speed)
  const hall = new Hall()
  const listener = await listen({ type: transportType(), host: '127.0.0.1', port },
    serve, channel => hall.accept(channel))
  // At most 15 packets per second for each player, including late joins.
  const clock = setInterval(() => {
    for (let i = 0; i < speed * 2; i++) hall.tick(Date.now(), i >= speed * 2 - 2)
  }, 1000 / 15)
  return {
    origin: 'http://127.0.0.1:' + listener.port,
    setSpeed,
    async stop() { clearInterval(clock); await listener.stop() }
  }
}

if (import.meta.main) {
  const speed = Number(process.env.TEST_SPEED ?? '6')
  const runner = await testHost(speed, Number(process.env.PORT ?? '2577'), (await import('../server/static.ts')).serve)
  console.log('Local test host', runner.origin, speed + 'x simulation speed')
  process.once('SIGINT', () => void runner.stop())
  process.once('SIGTERM', () => void runner.stop())
}
