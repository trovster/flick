import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { mulberry32 } from '../sim/Noise.ts'

/** A sheet of A4, in millimetres. */
const WIDE = 210
const LONG = 297
/** Pixels for each millimetre of paper. */
const DOTS = 5
type Pen = CanvasRenderingContext2D

const WHITE = '#fbf9f2'
/** `ink` is the colour in the chooser, where it has one. */
export const PAPERS = {
  lined: { name: 'Lined' }, graph: { name: 'Graph' }, news: { name: 'Newspaper' },
  red: { name: 'Red', ink: '#e4573f' }, orange: { name: 'Orange', ink: '#f39a3b' }, yellow: { name: 'Yellow', ink: '#f6cf4c' },
  green: { name: 'Green', ink: '#5fb87d' }, blue: { name: 'Blue', ink: '#58a9dd' }, pink: { name: 'Pink', ink: '#ee8fae' },
} satisfies Record<string, { name: string; ink?: string }>
export type PaperId = keyof typeof PAPERS
export const PAPER_IDS = Object.keys(PAPERS) as PaperId[]

function line(pen: Pen, x0: number, y0: number, x1: number, y1: number, colour: string, width: number) {
  pen.strokeStyle = colour; pen.lineWidth = width
  pen.beginPath(); pen.moveTo(x0, y0); pen.lineTo(x1, y1); pen.stroke()
}
function lined(pen: Pen) {
  for (let y = 32; y < LONG - 6; y += 8) line(pen, 0, y, WIDE, y, '#9cc4e4', 0.4)
  line(pen, 26, 0, 26, LONG, '#ec8d8d', 0.5)
  pen.fillStyle = '#c9c4b6'
  for (const y of [40, 148.5, 257]) { pen.beginPath(); pen.arc(11, y, 3, 0, 7); pen.fill() }
}
function graph(pen: Pen) {
  for (let i = 0; i * 5 <= LONG; i++) {
    const strong = i % 10 === 0, colour = strong ? '#7fbf9c' : '#b9dcc8', width = strong ? 0.45 : 0.28
    line(pen, 0, i * 5 + 1, WIDE, i * 5 + 1, colour, width)
    if (i * 5 <= WIDE) line(pen, i * 5, 0, i * 5, LONG, colour, width)
  }
}

const STORIES = [
  'Witnesses in the canteen described a low, hopeful bounce on Tuesday, a brush with a water jug and then a round of applause from the dinner staff, who had only come out to wipe the tables.',
  'It was going in until the custard, said a spokesperson for the paper, which began the day as a shopping list. The custard has declined to apologise.',
  'Experts advise a relaxed finger and a careful look at the trays. Allow for the roll, they warn, and then allow for it a little more.',
  'Two juice boxes were knocked over during second sitting. Both have since been stood up again and are said to be comfortable.',
  'A pupil was seen in the canteen on Saturday, when it is shut. Staff are not sure why, and nobody has had the heart to ask. The stools were up at the time.',
  'Outlook: mostly level, with gaps between the tables and a patch of milk moving in on Thursday. Chance of a second helping, one hundred per cent.',
]
/** The front page is different at the weekend, when the canteen is closed. */
function news(pen: Pen, page: number, closed: boolean) {
  const serif = 'Georgia, "Times New Roman", serif', ink = '#3d3a36', random = mulberry32(page + 4)
  const text = (words: string, x: number, y: number, size: number, style = '') => { pen.font = `${style} ${size}px ${serif}`; pen.fillText(words, x, y) }
  // The story under the headline comes first.
  let lead = closed && !page ? STORIES.find(story => story.includes('Saturday')) : undefined
  /** Fills a column with stories, and returns nothing: it stops at the bottom. */
  const column = (x: number, top: number, bottom: number, width: number) => {
    pen.font = `2.5px ${serif}`; pen.textAlign = 'left'
    let y = top
    while (y < bottom) {
      const words = (lead ?? STORIES[Math.floor(random() * STORIES.length)]!).split(' ')
      lead = undefined
      let row = '  '
      for (const word of words) {
        if (pen.measureText(row + word).width > width) { if (y < bottom) pen.fillText(row, x, y); y += 3.3; row = '' }
        row += word + ' '
      }
      if (y < bottom) pen.fillText(row, x, y)
      y += 3.3
    }
  }
  pen.fillStyle = ink; pen.textAlign = 'center'
  const [title, headline, second] = page
    ? ['Sport', 'Down in one, says pupil', 'Dinner staff “have seen better”']
    : closed ? ['The Lunch Times', 'Pupil seen in canteen on Saturday', '“We’re shut,” say dinner staff']
    : ['The Lunch Times', 'Ball just misses juice box', '“It was the custard,” says flicker']
  text(title, WIDE / 2, 22, page ? 15 : 19, 'bold')
  line(pen, 10, 27, WIDE - 10, 27, ink, 0.6); line(pen, 10, 33, WIDE - 10, 33, ink, 0.3)
  text('Second sitting edition  ·  Free to anyone who can flick it', WIDE / 2, 31.3, 2.8, 'italic')
  text(headline, WIDE / 2, 50, closed && !page ? 10.9 : 15, 'bold')
  text(second, WIDE / 2, 59, 6, 'italic')
  // A picture made of dots: a ball on its way between two juice boxes.
  const left = page ? 78 : 10, right = left + 122, top = 66, bottom = 146
  for (let y = top; y < bottom; y += 1.5) for (let x = left + (Math.round(y / 1.5) % 2) * 0.75; x < right; x += 1.5) {
    const u = x - left, v = y - top, away = Math.hypot(u - 44, v - 24), box = v > 36 && v < 70 && (u > 64 && u < 78 || u > 100 && u < 114) || v > 27 && v <= 36 && (Math.abs(u - 71) < 1.6 || Math.abs(u - 107) < 1.6), arc = Math.abs(v - 24 - (u - 44) ** 2 * 0.03) < 1.2 && u < 34 && Math.floor(u / 5) % 2
    const tone = away < 10 ? 0.06 + Math.max(0, (u - 44 + v - 24) / 28) + (Math.floor(u * 0.6 - v * 0.9) % 4 ? 0 : 0.2) : box ? (v > 47 && v < 53 ? 0.05 : 0.95) : arc ? 0.8 : v > 68 ? 0.5 : 0.22 + v * 0.0014
    pen.beginPath(); pen.arc(x, y, 0.82 * Math.sqrt(Math.min(1, tone)), 0, 7); pen.fill()
  }
  const beside = page ? 10 : 138
  column(beside, 69, 146, 60)
  for (let i = 0; i < 3; i++) column(10 + i * 65, 156, 218, 60)
  line(pen, 10, 222, WIDE - 10, 222, ink, 0.4)
  pen.textAlign = 'left'
  text(page ? 'Peas roll further, study finds' : closed ? 'Weather: lovely, outside' : 'Weather: custard, later', 10, 231, 7.5, 'bold')
  for (let i = 0; i < 3; i++) column(10 + i * 65, 238, 290, 60)
}

/** Draws one side of a sheet, with its top edge at the top. */
function draw(id: PaperId, back: boolean, closed: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = WIDE * DOTS; canvas.height = LONG * DOTS
  const pen = canvas.getContext('2d')!, paper = PAPERS[id]
  pen.scale(DOTS, DOTS)
  pen.fillStyle = id === 'news' ? '#e6e0d2' : 'ink' in paper && !back ? paper.ink : WHITE
  pen.fillRect(0, 0, WIDE, LONG)
  if (id === 'lined') lined(pen)
  if (id === 'graph') graph(pen)
  if (id === 'news') news(pen, back ? 1 : 0, closed)
  // Faint fibres, so that plain paper isn't flat colour.
  const random = mulberry32(back ? 5 : 6)
  for (let i = 0; i < 2600; i++) {
    const x = random() * WIDE, y = random() * LONG, a = random() * 7, l = 0.5 + random() * 2
    line(pen, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, random() < 0.5 ? 'rgb(255 255 255 / 0.16)' : 'rgb(70 50 20 / 0.05)', 0.22)
  }
  return canvas
}

const drawn = new Map<string, HTMLCanvasElement>()
export function sheet(id: PaperId, back = false, closed = false) {
  const key = id + back + (id === 'news' && closed)
  if (!drawn.has(key)) drawn.set(key, draw(id, back, closed))
  return drawn.get(key)!
}
export function texture(id: PaperId, back: boolean, closed: boolean) {
  const map = new CanvasTexture(sheet(id, back, closed))
  map.colorSpace = SRGBColorSpace; map.anisotropy = 8
  // Turned over, left is right.
  if (back) { map.wrapS = RepeatWrapping; map.repeat.x = -1; map.offset.x = 1 }
  return map
}
