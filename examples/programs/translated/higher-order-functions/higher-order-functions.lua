local function double(value)
    return value * 2
end

local function apply_twice(callback, value)
    return callback(callback(value))
end

local operation = double
print(apply_twice(operation, 7))
print(apply_twice(function(value)
    return value + 3
end, 7))
