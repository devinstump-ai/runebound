// Source mode runs without installing packages or accessing a remote CDN.
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { delimiter } from 'node:path'
const env = {...process.env, TRANSPORT:'websocket', SERVE_SOURCE:'1',
  NODE_PATH:[fileURLToPath(new URL('../vendor', import.meta.url)),process.env.NODE_PATH].filter(Boolean).join(delimiter)}
const child = spawn(process.execPath, process.argv.length > 2 ? process.argv.slice(2) : ['server/index.ts'],
  {env, cwd:fileURLToPath(new URL('..',import.meta.url)), stdio:'inherit'})
for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>child.kill(signal))
child.on('exit', code => process.exitCode = code ?? 0)
