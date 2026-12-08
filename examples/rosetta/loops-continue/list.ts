for (let counter: number = 1; counter < 11; counter++) {
  if (counter % 5 === 0) {
    console.log(counter);
    continue;
  }
  process.stdout.write(String(counter));
  process.stdout.write(', ');
}
