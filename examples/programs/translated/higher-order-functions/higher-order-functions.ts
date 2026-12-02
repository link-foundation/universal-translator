function double(value: number): number {
    return value * 2;
}

function applyTwice(callback: (arg0: number) => number, value: number): number {
    return callback(callback(value));
}

const operation = double;
console.log(applyTwice(operation, 7));
console.log(applyTwice((value: number) => value + 3, 7));
