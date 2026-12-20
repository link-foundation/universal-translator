// Directed segments (1,5,2) -> (9,1,8) and (5,4,0) -> (3,7,7).
export const directedVectors = {
  pageid: 10563,
  revision: 416180,
  expected: [6, -1, 13, 10, -7, -1, 24, -12, 18, 4, -2, 3],
  js: `function component(a, b, operation, scalar) {
 let result = a + b;
 if (operation === 1) { result = a - b; }
 if (operation === 2) { result = a * scalar; }
 if (operation === 3) { result = Math.trunc(a / scalar); }
 return result;
}
for (let action = 0; action < 4; action++) {
 let origin = 251;
 let target = 819;
 let start = 45;
 let end = 773;
 let factor = 3;
 if (action === 3) { factor = 2; }
 for (let axis = 0; axis < 3; axis++) {
  const u = target % 10 - origin % 10;
  const v = end % 10 - start % 10;
  const coordinate = component(u, v, action, factor);
  console.log(coordinate);
  origin = Math.trunc(origin / 10);
  target = Math.trunc(target / 10);
  start = Math.trunc(start / 10);
  end = Math.trunc(end / 10);
 }
}`,
  python: `action = 0
while action < 4:
    axis = 0
    while axis < 3:
        p = 1
        q = 9
        r = 5
        s = 3
        if axis == 1:
            p = 5
            q = 1
            r = 4
            s = 7
        if axis == 2:
            p = 2
            q = 8
            r = 0
            s = 7
        base = p + r
        tip = q + s
        if action == 1:
            base = p + s
            tip = q + r
        if action == 2:
            base = p * 3
            tip = q * 3
        if action == 3:
            base = p
            tip = q
        result = tip - base
        if action == 3:
            result = result // 2
        print(result)
        axis = axis + 1
    action = action + 1`,
};
