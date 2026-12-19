const cells = new Array(4).fill(2);
let cell = 4;
for (let pass = 0; pass < 2; pass += 1) {
  cell = cell - 4 + pass;
  while (cell < 4) {
    cells[cell] = cells[cell] * 2 + pass;
    cell = cell + 1;
  }
}
for (let item = 0; item < 4; item += 1) {
  if (cells[item] >= 4) {
    console.log(cells[item] + item);
  }
}
