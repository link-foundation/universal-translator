def apply_to_each(callback)
    values = [1, 2, 3]
    for value in values
        puts callback.call(value)
    end
end

apply_to_each(->(value) { value * 3 })
