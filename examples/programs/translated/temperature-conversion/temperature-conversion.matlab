1;

% Convert temperatures between Celsius and Fahrenheit
function result = to_fahrenheit(celsius)
    result = celsius * 9.0 / 5.0 + 32.0;
    return;
end

function result = to_celsius(fahrenheit)
    result = (fahrenheit - 32.0) * 5.0 / 9.0;
    return;
end

fprintf('%g\n', to_fahrenheit(37.5));
fprintf('%g\n', to_fahrenheit(-17.5));
fprintf('%g\n', to_celsius(99.5));
fprintf('%g\n', to_celsius(0.5));
