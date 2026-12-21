while (true) {
  const first: number = Math.floor(Math.random() * 20);
  console.log(first);
  if (first === 10) {
    break;
  }
  console.log(Math.floor(Math.random() * 20));
}
