-- Compare texts in Unicode scalar order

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

print(ut_scalar_compare("😀", ""))
print(ut_scalar_compare("cat", "catalog"))
print(ut_scalar_compare("café", "café"))
print(ut_scalar_compare("é", "é"))
