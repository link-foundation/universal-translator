// Print each command-line argument in order.

const argumentsList = process.argv.slice(2);
for (const argument of argumentsList) {
    console.log(argument);
}
