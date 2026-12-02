local function make_adder(offset)
    local scale = 2
    local add = function(value)
        return value + offset * scale
    end
    return add
end

local add_six = make_adder(3)
local add_ten = make_adder(5)
print(add_six(10))
print(add_ten(10))
print(add_six(20))
