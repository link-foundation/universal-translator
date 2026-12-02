-- Count non-overlapping occurrences of a substring

-- Universal Translator Unicode scalar operation: ut_scalar_length
local function ut_scalar_length(text)
    local _, continuation = text:gsub("[\128-\191]", "")
    return #text - continuation
end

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

local function occurrences(haystack, needle)
    local width = ut_scalar_length(needle)
    if width == 0 then
        return 0
    end
    local count = 0
    local index = 0
    local size = ut_scalar_length(haystack)
    while index + width <= size do
        if ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0 then
            count = count + 1
            index = index + width
        else
            index = index + 1
        end
    end
    return count
end

print(occurrences("😀a😀a😀", "😀a"))
print(occurrences("aaaaa", "aa"))
print(occurrences("😀", ""))
