import {start} from '../server/index.ts'
import {verify} from './check-online.mjs'

const game = await start({host:'127.0.0.1',port:0,origin:undefined})
try {
  await verify('http://127.0.0.1:'+game.port)
} finally {
  await game.stop()
}

// A rolling deploy can also probe the existing public release from the build
// machine. The first deployment has no live predecessor, so this is advisory.
const publicUrl = process.env.RENDER_EXTERNAL_URL
if (publicUrl && publicUrl.startsWith('https://')) {
  try {
    await verify(publicUrl)
  } catch (error) {
    console.warn('Previous release unavailable for public test:', error.message)
  }
}
