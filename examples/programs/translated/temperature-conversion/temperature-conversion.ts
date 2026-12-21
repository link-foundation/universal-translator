// Convert temperatures between Celsius and Fahrenheit
function toFahrenheit(celsius: number): number {
    return celsius * 9.0 / 5.0 + 32.0;
}

function toCelsius(fahrenheit: number): number {
    return (fahrenheit - 32.0) * 5.0 / 9.0;
}

console.log(toFahrenheit(37.5));
console.log(toFahrenheit(-17.5));
console.log(toCelsius(99.5));
console.log(toCelsius(0.5));
