import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { extname } from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import type { RequestListener } from 'node:http'

const root = new URL('../', import.meta.url)
const source = process.env.SERVE_SOURCE === '1' || !existsSync(new URL('dist/index.html',root))
const mime:Record<string,string> = {'.html':'text/html; charset=utf-8','.ts':'text/javascript; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'}
const cache = new Map<string, Buffer>()
export const serve:RequestListener = (req,res) => {
  if(req.method!=='GET' && req.method!=='HEAD'){ res.writeHead(405).end(); return }
  let path = req.url!.split('?')[0]
  if (path==='/') path='/index.html'
  const type = mime[extname(path)]
  if(!type || !/^\/[A-Za-z0-9_./-]+$/.test(path) || path.includes('..') || path.includes('//')){
    res.writeHead(404).end()
    return
  }
  const local = path==='/index.html' || /^\/(client|shared)\/.+\.(ts|css)$/.test(path)
  const base = source ? local ? '.' : './public' : './dist'
  try {
    let bytes = cache.get(path)
    if(!bytes){
      const file = fileURLToPath(new URL(base+path,root))
      bytes = readFileSync(file)
      if (path.endsWith('.ts')) bytes = Buffer.from(stripTypeScriptTypes(bytes.toString()))
      if(!source) cache.set(path,bytes)
    }
    res.writeHead(200,{'content-type':type, 'content-length':bytes.length,
      'cache-control':path.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache',
      'x-content-type-options':'nosniff','referrer-policy':'no-referrer',
      'content-security-policy':"default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'"})
    res.end(req.method==='HEAD'?undefined:bytes)
  } catch { res.writeHead(404).end() }
}
