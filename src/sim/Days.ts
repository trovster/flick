/** Metres. x runs down the tables, y is up from the table tops and z is across. */
export type Vec = [number, number, number]
/** [x from, x to, y from, y to, z from, z to] */
export type Box = [number, number, number, number, number, number]
/** What the ball can touch. */
export type Hit = 'table' | 'tray' | 'jug' | 'carton' | 'stool' | 'floor' | 'custard' | 'milk' | 'polish'
/** Something that stops the ball. A round one is an upright cylinder that fills its box. */
export interface Solid { what: Hit; box: Box; round?: boolean }

/** The table tops, and how far down the floor is. */
export const TABLE = { wide: 0.76, thick: 0.04 }
export const FLOOR = -0.74
export const STOOL = { r: 0.15, top: -0.32, z: 0.62, seat: 0.035, leg: 0.02 }
/** The ball starts here, on the first table. */
export const START = 0.2
/** A juice box: along the table, up and across. */
export const JUICE = { long: 0.048, high: 0.128, wide: 0.066 }

export interface Lunch { prop: 'tray' | 'jug' | 'cartons' | 'stool'; x: number; z: number; /** Along the table, up and across. A jug is round, and so is a stool, which is upside down. */ size: Vec }
export interface Spill { what: 'custard' | 'milk' | 'polish'; x: number; z: number; r: number }
export interface Day {
  name: string
  /** Nobody's here: the hatch is shut and the stools are up on the tables. */
  closed?: true
  /** What the board by the hatch says. */
  menu: string[]
  /** Where each table starts and ends. The middle of each is z = 0. */
  tables: [number, number][]
  /** Halfway between the juice boxes, and the gap between them. */
  goal: { x: number; z: number; gap: number }
  lunch: Lunch[]
  spills: Spill[]
}
const tray = (x: number, z: number, long = 0.3, wide = 0.4): Lunch => ({ prop: 'tray', x, z, size: [long, 0.036, wide] }), jug = (x: number, z: number): Lunch => ({ prop: 'jug', x, z, size: [0.11, 0.2, 0.11] })
/** Up on a table for the weekend: a seat to roll over, and a leg to flick round. */
const stool = (x: number, z: number): Lunch => ({ prop: 'stool', x, z, size: [STOOL.r * 2, STOOL.top - FLOOR, STOOL.r * 2] })

/** The week. The canteen is drawn from the same table as the lunch you hit. */
export const DAYS = {
  monday: { name: 'Monday', menu: ['Jacket potato', 'with beans', 'or more beans'], tables: [[0, 1.8], [2.2, 4]], goal: { x: 3.8, z: 0, gap: 0.3 }, lunch: [], spills: [] },
  tuesday: { name: 'Tuesday', menu: ['Pasta bake', 'Garden peas', 'Water, in jugs'], tables: [[0, 1.8], [2.2, 4]], goal: { x: 3.8, z: 0.12, gap: 0.26 }, lunch: [tray(1.3, -0.12), jug(2.9, 0.1)], spills: [] },
  wednesday: {
    name: 'Wednesday', menu: ['Cottage pie', 'Sponge and custard', '(mind the custard)'], tables: [[0, 1.8], [2.3, 4.1], [4.6, 6.4]], goal: { x: 6.2, z: 0, gap: 0.26 },
    lunch: [tray(1.4, 0.1), tray(3.4, -0.1)], spills: [{ what: 'custard', x: 2.9, z: 0.1, r: 0.16 }],
  },
  thursday: {
    name: 'Thursday', menu: ['Sausage and mash', 'Milk', 'Mostly on the table'], tables: [[0, 1.8], [2.3, 4.1], [4.6, 6.4]], goal: { x: 6.2, z: -0.14, gap: 0.24 },
    lunch: [jug(1.2, 0), tray(3.2, 0.14, 0.4, 0.3), jug(5.4, -0.12)], spills: [{ what: 'milk', x: 5, z: 0.12, r: 0.18 }],
  },
  friday: {
    name: 'Friday', menu: ['Fish and chips', 'Peas, again', 'Custard, still'], tables: [[0, 1.8], [2.4, 4.2], [4.8, 6.6]], goal: { x: 6.4, z: 0.1, gap: 0.22 },
    lunch: [{ prop: 'cartons', x: 1.4, z: 0, size: [0.08, 0.12, 0.5] }, tray(3, -0.16), jug(3.7, 0.18), tray(5.6, 0.08, 0.3, 0.3)], spills: [{ what: 'custard', x: 5.1, z: -0.1, r: 0.16 }],
  },
  weekend: {
    name: 'Weekend', closed: true, menu: ['Closed', 'Why are you even here?', '(detention)'], tables: [[0, 1.8], [2.4, 4.2], [4.8, 6.6]], goal: { x: 6.4, z: -0.08, gap: 0.2 },
    lunch: [stool(1.25, 0), stool(2.95, 0.2), stool(3.5, -0.2), stool(5.65, 0.16)], spills: [{ what: 'polish', x: 5.15, z: -0.1, r: 0.18 }],
  },
} satisfies Record<string, Day>
export type DayId = keyof typeof DAYS
export const DAY_IDS = Object.keys(DAYS) as DayId[]

const around = (x: number, z: number, long: number, high: number, wide: number, foot = 0): Box => [x - long / 2, x + long / 2, foot, foot + high, z - wide / 2, z + wide / 2]
/** Where the stools stand along a table. */
export const stools = ([from]: [number, number]) => [0, 1, 2, 3].flatMap(i => [-1, 1].map(side => [from + 0.24 + i * 0.44, side * STOOL.z] as const))
/** Everything that stops the ball, apart from the two juice boxes and the floor. */
export const solids = ({ tables, lunch }: Day): Solid[] => [
  ...tables.map(([a, b]): Solid => ({ what: 'table', box: [a, b, -TABLE.thick, 0, -TABLE.wide / 2, TABLE.wide / 2] })),
  ...lunch.flatMap(({ prop, x, z, size: [long, high, wide] }): Solid[] => prop === 'stool'
    ? [{ what: 'stool', box: around(x, z, long, STOOL.seat, wide), round: true }, { what: 'stool', box: around(x, z, STOOL.leg * 2, high, STOOL.leg * 2), round: true }]
    : [{ what: prop === 'cartons' ? 'carton' : prop, box: around(x, z, long, high, wide), round: prop === 'jug' }]),
  ...tables.flatMap(table => stools(table).map(([x, z]): Solid => ({ what: 'stool', box: around(x, z, STOOL.r * 2, STOOL.seat, STOOL.r * 2, STOOL.top - STOOL.seat), round: true }))),
]
/** The two juice boxes, standing up. */
export const juice = ({ goal: { x, z, gap } }: Day) => [-1, 1].map(side => around(x, z + side * (gap + JUICE.wide) / 2, JUICE.long, JUICE.high, JUICE.wide))
