def double(value)
    return value * 2
end

def apply_twice(callback, value)
    return callback.call(callback.call(value))
end

operation = method(:double)
puts apply_twice(operation, 7)
puts apply_twice(->(value) { value + 3 }, 7)
