function ping() {
  console.log('ping');
}
function pong() {
  console.log('pong');
}
function repeatAction(action, count) {
  let index = 0;
  while (index < count) {
    action();
    index += 1;
  }
}
repeatAction(ping, 3);
repeatAction(pong, 0);
repeatAction(pong, 1);
