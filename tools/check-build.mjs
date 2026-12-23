import {start} from '../server/index.ts'
import {verify} from './check-online.mjs'

const game = await start({host:'127.0.0.1',port:0,origin:undefined})
try {
  await verify('http://127.0.0.1:'+game.port)
} finally {
  await game.stop()
}
