// Use both permutation sums as defined on the page, including for
// matrices that are neither symmetric nor skew. M(i,j)=2j(i²+j²).
function sums() {
  let signed = 0;
  let plain = 0;
  function walk(order, unused) {
    if (unused.length === 0) {
      const [a, b, c, d] = order;
      const inversions = order.reduce(
        (n, x, i) => n + order.slice(i + 1).filter((y) => y < x).length,
        0
      );
      const product = 4 * (a * a * b + b ** 3) * (c * c * d + d ** 3);
      signed += (-1) ** inversions * product;
      plain += product;
    }
    for (const i of unused) {
      walk(
        [...order, i],
        unused.filter((value) => value !== i)
      );
    }
  }
  walk([], [0, 1, 2, 3]);
  return [signed / 8, plain / 8];
}
export const pfaffian = {
  pageid: 21247,
  revision: 420930,
  expected: sums(),
  js: `let pf = 0;
let hf = 0;
for (let j = 1; j < 4; j++) {
  const k = j % 3 + 1;
  const l = k % 3 + 1;
  const first = j * j * j;
  const magnitude = k * k + l * l;
  const forward = l * magnitude;
  const reverse = k * magnitude;
  pf += first * (forward - reverse);
  hf += first * (forward + reverse);
}
console.log(pf);
console.log(hf);`,
  python: `signed = 0
plain = 0
a = 0
while a < 4:
    b = 0
    while b < 4:
        if b != a:
            c = 0
            while c < 4:
                if c != a:
                    if c != b:
                        pair = a + b
                        triple = pair + c
                        d = 6 - triple
                        aa = a * a
                        bb = b * b
                        cc = c * c
                        dd = d * d
                        first = aa + bb
                        second = cc + dd
                        left = b * first
                        right = d * second
                        term = left * right
                        plain = plain + term
                        ab = b - a
                        ac = c - a
                        ad = d - a
                        bc = c - b
                        bd = d - b
                        cd = d - c
                        u = ab * ac
                        v = ad * bc
                        w = bd * cd
                        uv = u * v
                        sign = uv * w
                        if sign < 0:
                            term = 0 - term
                        signed = signed + term
                c = c + 1
        b = b + 1
    a = a + 1
pf = signed // 2
hf = plain // 2
print(pf)
print(hf)`,
};
