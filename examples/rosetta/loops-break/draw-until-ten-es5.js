/* eslint-disable no-var -- This fixture runs on Node 0.10. */

while (true) {
  var first = Math.floor(Math.random() * 20);
  console.log(first);
  if (first === 10) {
    break;
  }
  console.log(Math.floor(Math.random() * 20));
}
