local function apply_to_each(callback)
    local values = {1, 2, 3}
    for _, value in ipairs(values) do
        print(callback(value))
    end
end

apply_to_each(function(value)
    return value * 3
end)
