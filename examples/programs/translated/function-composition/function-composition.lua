local function square(value)
    return value * value
end

local function add_one(value)
    return value + 1
end

local function compose(outer, inner)
    return function(value)
        return outer(inner(value))
    end
end

local square_after_add = compose(square, add_one)
local add_after_square = compose(add_one, square)
print(square_after_add(4))
print(add_after_square(4))
print(compose(square_after_add, add_after_square)(2))
