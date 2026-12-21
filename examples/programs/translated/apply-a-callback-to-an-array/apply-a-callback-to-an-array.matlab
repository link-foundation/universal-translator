1;

function apply_to_each(callback)
    values = [1, 2, 3];
    for value = builtin('reshape', values, 1, [])
        fprintf('%d\n', feval(callback, value));
    end
end

apply_to_each(@(value) value * 3);
