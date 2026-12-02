-- Extract a range by scalar position

-- Universal Translator Unicode scalar operation: ut_scalar_slice
local function ut_scalar_slice(text, start, finish)
    start = math.max(0, start)
    if finish <= start then return "" end
    local values, index = {}, 0
    for value in text:gmatch("[^\128-\191][\128-\191]*") do
        if index == finish then break end
        if index >= start then values[#values + 1] = value end
        index = index + 1
    end
    return table.concat(values)
end

local input = "a😀éz"
print(ut_scalar_slice(input, 1, 4))
print(ut_scalar_slice(input, -2, 2))
print(ut_scalar_slice(input, 4, 2))
