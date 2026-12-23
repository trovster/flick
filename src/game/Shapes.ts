import { BoxGeometry, BufferAttribute, BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, Matrix4, Mesh, MeshLambertMaterial, Vector3 } from 'three'
import type { Material } from 'three'
import type { Box, Vec } from '../sim/Days.ts'

export const C = {
  boards: ['#d9a15c', '#d49a54', '#dda765', '#cf944f'], mint: '#a9d8c4', mintDark: '#8fc5b0', brick: '#c96f55', brickDark: '#b9614a', cream: '#f3ead2', wood: '#b57b46', woodLight: '#c98d54', woodDark: '#94602f',
  roof: '#e6efe2', steel: '#6f9d93', white: '#fbf7ea', orange: '#ef7f3f', line: '#fdf6e3', blue: '#3f8fc4', red: '#d4553f', slate: '#33454d', dark: '#24333a', yellow: '#f2c14b', board: '#2c5f50', beige: '#e2d7bd', leaf: '#4f9a63',
}
export const SKY = '#d6f1ea'

/** Collects flat-coloured shapes into one mesh. */
export class Shapes {
  private at: number[] = []
  private paint: number[] = []
  private colour = new Color()
  /** A triangle or a four-sided face, anticlockwise from the front. */
  face(colour: string, ...p: Vec[]) {
    this.colour.set(colour)
    for (let i = 1; i + 1 < p.length; i++) for (const v of [p[0]!, p[i]!, p[i + 1]!]) { this.at.push(...v); this.paint.push(this.colour.r, this.colour.g, this.colour.b) }
    return this
  }
  box([a, b, c, d, e, f]: Box, colour: string, top = colour) {
    return this.face(colour, [b, c, f], [b, c, e], [b, d, e], [b, d, f]).face(colour, [a, c, e], [a, c, f], [a, d, f], [a, d, e])
      .face(top, [a, d, f], [b, d, f], [b, d, e], [a, d, e]).face(colour, [a, c, e], [b, c, e], [b, c, f], [a, c, f])
      .face(colour, [a, c, f], [b, c, f], [b, d, f], [a, d, f]).face(colour, [b, c, e], [a, c, e], [a, d, e], [b, d, e])
  }
  /** A straight bar between two points. */
  bar(from: Vec, to: Vec, thick: number, colour: string) {
    const a = new Vector3(...from), b = new Vector3(...to), along = b.clone().sub(a), length = along.length()
    const box = new BoxGeometry(thick, thick, length)
    box.applyMatrix4(new Matrix4().lookAt(b, a, Math.abs(along.y) > length * 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0)).setPosition(a.add(b).multiplyScalar(0.5)))
    return this.add(box, colour)
  }
  add(shape: BufferGeometry, colour: string) {
    const geometry = shape.index ? shape.toNonIndexed() : shape, position = geometry.attributes.position!
    this.colour.set(colour)
    for (let i = 0; i < position.count; i++) { this.at.push(position.getX(i), position.getY(i), position.getZ(i)); this.paint.push(this.colour.r, this.colour.g, this.colour.b) }
    shape.dispose(); geometry.dispose()
    return this
  }
  /** An upright cylinder or cone. */
  drum([x, y, z]: Vec, low: number, top: number, high: number, colour: string, sides = 12) { return this.add(new CylinderGeometry(top, low, high, sides).translate(x, y + high / 2, z), colour) }
  ball([x, y, z]: Vec, r: number, colour: string) { return this.add(new IcosahedronGeometry(r, 1).translate(x, y, z), colour) }
  mesh(material: Material) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.at), 3)); g.setAttribute('color', new BufferAttribute(new Float32Array(this.paint), 3))
    g.computeVertexNormals()
    return new Mesh(g, material)
  }
}
export const low = (options = {}) => new MeshLambertMaterial({ vertexColors: true, flatShading: true, ...options })
