let term = 0;
let total = 0;
while (term < 50) {
  console.log(total);
  const nextTerm = term + 1;
  const updatedTotal = total + (term + 1) * (term + 1) * (term + 1);
  term = nextTerm;
  total = updatedTotal;
}
