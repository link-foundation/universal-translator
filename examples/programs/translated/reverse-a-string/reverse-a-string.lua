-- Reverse the scalar values in a text

-- Universal Translator Unicode scalar operation: ut_scalar_characters
local function ut_scalar_characters(text)
    local values = {}
    for value in text:gmatch("[^\128-\191][\128-\191]*") do
        values[#values + 1] = value
    end
    return values
end

local input = "a😀é"
local reversed = ""
local characters = ut_scalar_characters(input)
for _, scalar in ipairs(characters) do
    reversed = scalar .. reversed
end
print(reversed)
