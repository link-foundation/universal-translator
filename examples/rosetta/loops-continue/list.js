for (let index = 1; index <= 10; index++) {
  if (index % 5 === 0) {
    console.log(index);
    continue;
  }
  process.stdout.write(String(index));
  process.stdout.write(', ');
}
