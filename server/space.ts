import type { Point } from '../shared/maps.ts'

export const sq = (v: number) => v*v
export const dist2 = (a: Point, b: Point) => sq(a.x-b.x)+sq(a.y-b.y)
export const towards = (a: Point, b: Point) => Math.atan2(b.y-a.y,b.x-a.x)
export const offset = (p: Point, angle: number, delta: number) =>
  ({x: p.x+Math.cos(angle)*delta, y:p.y+Math.sin(angle)*delta})

/** Squared distance to a swept projectile or dash. Handles zero-length sweeps. */
export function lineDist2(p: Point, a: Point, b: Point) {
  const dx=b.x-a.x, dy=b.y-a.y
  const t=Math.max(0, Math.min(1, ((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)))
  return sq(p.x-a.x-dx*t)+sq(p.y-a.y-dy*t)
}

/** Active actors are indexed once per tick. Include movement slack when querying
 * a cell occupied at tick start. No quadratic search over all minion pairs. */
export class Grid<T extends Point> {
  cells: T[][] = []
  active: T[][] = []
  clear() {
    for (const list of this.active) list.length=0
    this.active.length=0
  }
  add(p: T) {
    const i=(p.x>>8)+32*(p.y>>8)
    const list = this.cells[i] ??= []
    if (!list.length) this.active.push(list)
    list.push(p)
  }
  nearby(p: Point, radius: number) {
    const range=radius+12, result: T[]=[]
    const x0=Math.max(0,(p.x-range)>>8), x1=(p.x+range)>>8
    const y0=Math.max(0,(p.y-range)>>8), y1=(p.y+range)>>8
    for(let y=y0;y<=y1;y++) {
      for(let x=x0;x<=x1;x++) {
        const list=this.cells[x+y*32]
        if(list) for(const q of list) if(dist2(p,q)<=radius*radius) result.push(q)
      }
    }
    return result
  }
}
