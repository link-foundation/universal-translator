-- Count the scalar values in a text

-- Universal Translator Unicode scalar operation: ut_scalar_length
local function ut_scalar_length(text)
    local _, continuation = text:gsub("[\128-\191]", "")
    return #text - continuation
end

local input = "a😀é"
print(ut_scalar_length(input))
print(ut_scalar_length(""))
