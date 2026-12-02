-- Check if a text reads the same in both directions

-- Universal Translator Unicode scalar operation: ut_scalar_length
local function ut_scalar_length(text)
    local _, continuation = text:gsub("[\128-\191]", "")
    return #text - continuation
end

-- Universal Translator Unicode scalar operation: ut_scalar_at
local function ut_scalar_at(text, index)
    if index < 0 then return "" end
    for value in text:gmatch("[^\128-\191][\128-\191]*") do
        if index == 0 then return value end
        index = index - 1
    end
    return ""
end

-- Universal Translator Unicode scalar operation: ut_scalar_compare
local function ut_scalar_compare(left, right)
    for index = 1, math.min(#left, #right) do
        local a, b = left:byte(index), right:byte(index)
        if a < b then return -1 end
        if a > b then return 1 end
    end
    if #left < #right then return -1 end
    if #left > #right then return 1 end
    return 0
end

local function palindrome(input)
    local size = ut_scalar_length(input)
    for index = 0, size - 1 do
        local first = ut_scalar_at(input, index)
        local last = ut_scalar_at(input, size - index - 1)
        if ut_scalar_compare(first, last) ~= 0 then
            return "no"
        end
    end
    return "yes"
end

print(palindrome("😀a😀"))
print(palindrome("😀ab"))
print(palindrome(""))
