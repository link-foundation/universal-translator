function double(value) {
    return value * 2;
}

function applyTwice(callback, value) {
    return callback(callback(value));
}

const operation = double;
console.log(applyTwice(operation, 7));
console.log(applyTwice((value) => value + 3, 7));
