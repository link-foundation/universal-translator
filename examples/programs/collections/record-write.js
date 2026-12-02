class Point {
  constructor(horizontal, vertical) {
    this.x = horizontal;
    this.y = vertical;
  }
}
const point = new Point(1, 2);
point.x = point.x + 8;
console.log(point.x, point.y);
