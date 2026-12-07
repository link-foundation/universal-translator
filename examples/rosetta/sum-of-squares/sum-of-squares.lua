local function squared_length(points)
    local total = 0.0
    for i = 1, #points do
        total = total + points[i] * points[i]
    end
    return total
end

print(squared_length({}))
print(squared_length({-2.5}))
print(squared_length({-3, 4, -12}))
print(squared_length({1.5, -2.25, 4.0}))
print(squared_length({-0.5, 0, 3, 2.75, -1.0, 0.125}))
