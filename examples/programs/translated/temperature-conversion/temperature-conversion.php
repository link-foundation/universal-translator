<?php

// Convert temperatures between Celsius and Fahrenheit
function toFahrenheit($celsius) {
    return $celsius * 9.0 / 5.0 + 32.0;
}

function toCelsius($fahrenheit) {
    return ($fahrenheit - 32.0) * 5.0 / 9.0;
}

echo toFahrenheit(37.5) . "\n";
echo toFahrenheit(-17.5) . "\n";
echo toCelsius(99.5) . "\n";
echo toCelsius(0.5) . "\n";
