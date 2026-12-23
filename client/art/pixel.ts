// Pixel painting helpers. Geometry is rasterised at sprite resolution once,
// then copied out of a shared atlas without expensive per-frame path work.
export type Ctx = CanvasRenderingContext2D
export type Ink = Record<string,string>
export const midnight = '#100e21'

export function sheet(w:number,h:number) {
  const el = document.createElement('canvas')
  el.width = w
  el.height = h
  const ctx = el.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return ctx
}

export function random(seed:number) {
  let state = seed | 0
  return () => ((state = (Math.imul(state,1664525) + 1013904223) | 0) >>> 0) / 4294967296
}

export class Brush {
  c: Ctx
  constructor(c:Ctx) { this.c = c }
  rect(x:number,y:number,w:number,h:number,color:string) {
    if (w <= 0 || h <= 0) return
    this.c.fillStyle=color
    this.c.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))
  }
  dot(x:number,y:number,color:string,size=1) { this.rect(x,y,size,size,color) }
  bevel(x:number,y:number,w:number,h:number,color:string,cut=1) {
    this.rect(x,y+cut,w,h-2*cut,color)
    for (let i=0;i<cut;i++) {
      this.rect(x+cut-i,y+i,w-2*(cut-i),1,color)
      this.rect(x+cut-i,y+h-i-1,w-2*(cut-i),1,color)
    }
  }
  // Digital differential analyser for all diagonal pixels.
  line(x:number,y:number,u:number,v:number,color:string,size=1) {
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v))))
    for (let i=0;i<=n;i++) this.dot(x+(u-x)*i/n,y+(v-y)*i/n,color,size)
  }
  ellipse(x:number,y:number,a:number,b:number,color:string) {
    b=Math.round(b)
    for(let i=-b;i<=b;i++) {
      const w=Math.round(Math.sqrt(1-i*i/((b+.25)*(b+.25)))*a)
      this.rect(x-w,y+i,w*2+1,1,color)
    }
  }
  stamp(x:number,y:number,drawing:string[],ink:Ink,flip=false) {
    for(let j=0;j<drawing.length;j++) {
      const row=drawing[j]
      for(let i=0;i<row.length;) {
        const token=row[i]
        let end=i+1
        while (row[end]===token) end++
        if (ink[token]) this.rect(x+(flip ? row.length-end : i),y+j,end-i,1,ink[token])
        i=end
      }
    }
  }
  mirror(x:number,fn:()=>void) {
    this.c.save()
    this.c.translate(x*2+1,0)
    this.c.scale(-1,1)
    fn()
    this.c.restore()
  }
  glow(x:number,y:number,w:number,h:number,col:string) {
    const ctx=this.c
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(1,h/w)
    const light=ctx.createRadialGradient(0,0,0,0,0,w)
    light.addColorStop(0,col)
    light.addColorStop(1,'transparent')
    ctx.fillStyle=light
    ctx.fillRect(-w,-w,w*2,w*2)
    ctx.restore()
  }
}

type Region = {source:HTMLCanvasElement,x:number,y:number,w:number,h:number,ax:number,ay:number}
const sprites=new Map<string, Region>()
let atlas: Ctx, x=1, y=1, row=0
export function tile(key:string,w:number,h:number,ax:number,ay:number,paint:(b:Brush)=>void) {
  const prev=sprites.get(key)
  if(prev) return prev
  if (x+w+2>1024) { x=1; y+=row+2; row=0 }
  if(!atlas || y+h+2>1024) { atlas=sheet(1024,1024); x=1; y=1; row=0 }
  atlas.save()
  atlas.beginPath()
  atlas.rect(x,y,w,h)
  atlas.clip()
  atlas.translate(x+ax,y+ay)
  paint(new Brush(atlas))
  atlas.restore()
  const region = {source:atlas.canvas,x,y,w,h,ax,ay}
  sprites.set(key,region)
  x+=w+2
  row=Math.max(row,h)
  return region
}
export function blit(c:Ctx,r:Region,x:number,y:number,scale=1,flip=false) {
  if(flip) {
    c.save()
    c.translate(Math.round(x),0)
    c.scale(-1,1)
    x=0
  }
  c.drawImage(r.source,r.x,r.y,r.w,r.h,Math.round(x-r.ax*scale),Math.round(y-r.ay*scale),r.w*scale,r.h*scale)
  if(flip) c.restore()
}

// Radial light maps are cached. These are cheap to animate at arbitrary sizes.
export function light(c:Ctx,x:number,y:number,r:number,color:string,tall=1) {
  const tex=tile('light.'+color,96,96,48,48,b=>b.glow(0,0,48,48,color))
  c.drawImage(tex.source,tex.x,tex.y,tex.w,tex.h,x-r,y-r*tall,r*2,r*2*tall)
}
