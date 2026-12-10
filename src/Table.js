export class Table {
  /** `source.pocketRadius` is read every time, so it can change while playing. */
  constructor({ width, height, color }, source) {
    this.width = width
    this.height = height
    this.color = color
    this.source = source
    this.pockets = [
      { x: 0, y: 0 },
      { x: width / 2, y: 0 },
      { x: width, y: 0 },
      { x: 0, y: height },
      { x: width / 2, y: height },
      { x: width, y: height },
    ]
  }

  get pocketRadius() {
    return this.source.pocketRadius
  }

  get centerY() {
    return this.height / 2
  }
}
