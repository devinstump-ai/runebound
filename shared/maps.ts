import type { Mode } from './types.ts'

export interface Point { x: number; y: number }
export interface Wall extends Point { r: number }
export interface Battleground {
  width: number
  height: number
  lanes: Point[][]
  walls: Wall[]
  cores: [Point, Point]
  spawns: [Point, Point]
  towers: [Point[], Point[]]
  camps: Point[]
  relics: Point[]
  boss: Point | null
}
const p = (x: number, y: number): Point => ({ x, y })
const pair = (width: number, x: number, y: number): [Point, Point] => [p(x,y),p(width-x,y)]
const mirrored = (width: number, left: Point[]): [Point[],Point[]] =>
  [left, left.map(({ x, y }) => p(width-x,y))]
const outer = [p(260,1200), p(450,800), p(800,360), p(2800,360), p(3150,800), p(3340,1200)]
const woods = [[610,960,96],[995,600,84],[1350,905,110],[1460,825,82],[219,384,155],[290,490,96]]

export const MAPS: Record<Mode, Battleground> = {
  duel: {
    width: 3200, height: 1000,
    lanes: [[p(225,500), p(2975,500)]],
    cores: pair(3200,225,500),
    spawns: pair(3200,100,500),
    towers: mirrored(3200,[p(640,500),p(1080,500)]),
    relics: pair(3200,1320,622),
    camps: [], walls: [], boss: null
  },
  kingdom: {
    width: 3600, height: 2400,
    lanes: [outer, [p(260,1200),p(3340,1200)], outer.map(({ x,y }) => p(x,2400-y))],
    cores: pair(3600,260,1200),
    spawns: pair(3600,125,1200),
    towers: mirrored(3600,[p(765,404),p(1050,1200),p(765,1996)]),
    relics: [],
    camps: [...pair(3600,975,815), ...pair(3600,975,1585), p(1800,750)],
    boss: p(1800,1650),
    walls: woods.flatMap(([x,y,r]) => pair(3600,x,y).flatMap(({x,y}) =>
      [{x,y,r},{x,y:2400-y,r}]))
  }
}

/** Static collision shared with the prediction pass. Inputs are desired world coordinates. */
export function move(mode: Mode, x: number, y: number, r = 16): Point {
  const map = MAPS[mode]
  const border = mode === 'duel' ? 300 : 60
  const left=60+r, right=map.width-60-r
  x = Math.max(left, Math.min(right,x))
  y = Math.max(border+r, Math.min(map.height-border-r,y))
  const requestedX=x, requestedY=y
  for (const wall of map.walls) {
    const dx = x-wall.x, dy = y-wall.y, radius = wall.r+r
    if (dx*dx + dy*dy >= radius*radius) continue
    const distance = Math.hypot(dx,dy)
    x = wall.x + (distance ? dx/distance : 1)*radius
    y = wall.y + (distance ? dy/distance : 0)*radius
    // Resolve the seam between paired forest circles in one step. Simply
    // pushing out of one side can put the player back inside the first.
    const prior=map.walls.find(other=>other!==wall && (x-other.x)**2+(y-other.y)**2 < (other.r+r)**2)
    if(prior) {
      const vx=prior.x-wall.x, vy=prior.y-wall.y, d=Math.hypot(vx,vy)
      const along=(radius**2-(prior.r+r)**2+d**2)/(2*d)
      const side=(requestedY-wall.y)*vx-(requestedX-wall.x)*vy
      const across=Math.sqrt(Math.max(0,radius**2-along**2))*(side<0?-1:1)
      x=wall.x+(along*vx-across*vy)/d
      y=wall.y+(along*vy+across*vx)/d
    }
    if(x<left || x>right) {
      x=x<left?left:right
      y=wall.y+Math.sqrt(Math.max(0,radius**2-(wall.x-x)**2))*(dy<0?-1:1)
    }
  }
  return { x,y }
}
