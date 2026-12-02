def square(value)
    return value * value
end

def add_one(value)
    return value + 1
end

def compose(outer, inner)
    return ->(value) { outer.call(inner.call(value)) }
end

square_after_add = compose(method(:square), method(:add_one))
add_after_square = compose(method(:add_one), method(:square))
puts square_after_add.call(4)
puts add_after_square.call(4)
puts compose(square_after_add, add_after_square).call(2)
