function squaredLength(points: number[]): number {
  let total = 0.0;
  let offset = points.length;
  while (offset > 0) {
    offset -= 1;
    const point = points[offset];
    total += point * point;
  }
  return total;
}

const empty: number[] = [];
const single: number[] = [-2.5];
const whole: number[] = [-3.0, 4.0, -12.0];
const fractions: number[] = [1.5, -2.25, 4.0];
const mixed: number[] = [-0.5, 0.0, 3.0, 2.75, -1.0, 0.125];
console.log(squaredLength(empty));
console.log(squaredLength(single));
console.log(squaredLength(whole));
console.log(squaredLength(fractions));
console.log(squaredLength(mixed));
