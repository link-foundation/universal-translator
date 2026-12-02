// A real printed by a function alone, beside functions that call each other.
function isEven(count) {
  if (count === 0) {
    return true;
  }
  return isOdd(count - 1);
}

function isOdd(count) {
  if (count === 0) {
    return false;
  }
  return isEven(count - 1);
}

function show(value) {
  console.log(`shown ${value / 4.0}`);
}

show(98.6);
show(-40.0);
if (isEven(10)) {
  show(0.5);
}
