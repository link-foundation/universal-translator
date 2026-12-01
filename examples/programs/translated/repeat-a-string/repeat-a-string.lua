-- Repeat a text a given number of times
local function repeat_(text, count)
    local result = ""
    for index = 0, count - 1 do
        result = result .. text
    end
    return result
end

print(repeat_("ha", 5))
print(repeat_("*", 3))
