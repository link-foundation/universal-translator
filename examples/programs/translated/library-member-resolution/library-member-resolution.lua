-- Universal Translator UTF-16 operation: ut_utf16_length
local function ut_utf16_length(text)
    local _, continuation = text:gsub("[\128-\191]", "")
    local _, pairs = text:gsub("[\240-\244]", "")
    return #text - continuation + pairs
end

-- Find an absolute value and count the elements of an array and a string.
local signed_value = -4
local items = {1, 2, 3}
local text = "a😀"
print(math.abs(signed_value))
print(#items)
print(ut_utf16_length(text))
