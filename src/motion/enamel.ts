import type { Point } from './stage'
/** Rasterize the UV triangles of a sheet metal panel. The vertices come
 * from the same camera as the wheel and lamp geometry. */
export function panel(
  c: CanvasRenderingContext2D,
  atlas: HTMLImageElement,
  bounds: [number, number, number, number],
  quad: [Point, Point, Point, Point],
) {
  const [a, b, d, e] = quad
  const [x, y, w, h] = bounds
  // Split the forward and reverse triangles at the common diagonal.
  // The overlap prevents antialiased shared edges becoming seams.
  const face = (o: Point, i: Point, j: Point, inverted: boolean) => {
    const midX = (o[0] + i[0] + j[0]) / 3,
      midY = (o[1] + i[1] + j[1]) / 3
    c.save()
    c.beginPath()
    for (const p of [o, i, j]) {
      const dx = p[0] - midX,
        dy = p[1] - midY
      const k = 1 + 0.9 / (Math.hypot(dx, dy) + 0.01)
      c.lineTo(midX + dx * k, midY + dy * k)
    }
    c.closePath()
    c.clip()
    c.transform((i[0] - o[0]) / w, (i[1] - o[1]) / w, (j[0] - o[0]) / h, (j[1] - o[1]) / h, o[0], o[1])
    if (inverted) c.transform(-1, 0, 0, -1, w, h)
    c.drawImage(atlas, x, y, w, h, 0, 0, w, h)
    c.restore()
  }
  face(a, b, e, false)
  face(d, e, b, true)
}
