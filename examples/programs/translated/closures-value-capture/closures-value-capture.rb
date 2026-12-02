def make_adder(offset)
    scale = 2
    add = ->(value) { value + offset * scale }
    return add
end

add_six = make_adder(3)
add_ten = make_adder(5)
puts add_six.call(10)
puts add_ten.call(10)
puts add_six.call(20)
