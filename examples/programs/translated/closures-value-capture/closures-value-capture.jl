function make_adder(offset)
    scale = 2
    add = (value) -> value + offset * scale
    return add
end

function main()
    add_six = make_adder(3)
    add_ten = make_adder(5)
    println(add_six(10))
    println(add_ten(10))
    println(add_six(20))
end

main()
