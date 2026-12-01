// Repeat a text a given number of times
function repeat(text: string, count: number): string {
    let result = "";
    for (let index = 0; index < count; index++) {
        result = `${result}${text}`;
    }
    return result;
}

console.log(repeat("ha", 5));
console.log(repeat("*", 3));
