1;

function result = double(value)
    result = value * 2;
    return;
end

function result = apply_twice(callback, value)
    result = feval(callback, feval(callback, value));
    return;
end

operation = @double;
fprintf('%d\n', apply_twice(operation, 7));
fprintf('%d\n', apply_twice(@(value) value + 3, 7));
