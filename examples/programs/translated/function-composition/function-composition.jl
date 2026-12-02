function square(value)
    return value * value
end

function add_one(value)
    return value + 1
end

function compose(outer, inner)
    return (value) -> outer(inner(value))
end

function main()
    square_after_add = compose(square, add_one)
    add_after_square = compose(add_one, square)
    println(square_after_add(4))
    println(add_after_square(4))
    println(compose(square_after_add, add_after_square)(2))
end

main()
