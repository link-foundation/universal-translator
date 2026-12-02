1;

function result = square(value)
    result = value * value;
    return;
end

function result = add_one(value)
    result = value + 1;
    return;
end

function result = compose(outer, inner)
    result = @(value) feval(outer, feval(inner, value));
    return;
end

square_after_add = compose(@square, @add_one);
add_after_square = compose(@add_one, @square);
fprintf('%d\n', feval(square_after_add, 4));
fprintf('%d\n', feval(add_after_square, 4));
fprintf('%d\n', feval(compose(square_after_add, add_after_square), 2));
