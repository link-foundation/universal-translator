// Convert temperatures between Celsius and Fahrenheit
function to_fahrenheit(celsius) {
    return (celsius * 9.0) / 5.0 + 32.0;
}

function to_celsius(fahrenheit) {
    return ((fahrenheit - 32.0) * 5.0) / 9.0;
}

show_debug_message(to_fahrenheit(37.5));
show_debug_message(to_fahrenheit(-17.5));
show_debug_message(to_celsius(99.5));
show_debug_message(to_celsius(0.5));
