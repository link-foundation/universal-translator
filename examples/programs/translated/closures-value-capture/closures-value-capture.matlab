1;

function result = make_adder(offset)
    scale = 2;
    add = @(value) value + offset * scale;
    result = add;
    return;
end

add_six = make_adder(3);
add_ten = make_adder(5);
fprintf('%d\n', feval(add_six, 10));
fprintf('%d\n', feval(add_ten, 10));
fprintf('%d\n', feval(add_six, 20));
