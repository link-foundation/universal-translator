// Convert temperatures between Celsius and Fahrenheit
function toFahrenheit(celsius: number): number {
    return celsius * 9 / 5 + 32;
}

function toCelsius(fahrenheit: number): number {
    return (fahrenheit - 32) * 5 / 9;
}

console.log(toFahrenheit(37.5));
console.log(toFahrenheit(-17.5));
console.log(toCelsius(99.5));
console.log(toCelsius(0.5));
