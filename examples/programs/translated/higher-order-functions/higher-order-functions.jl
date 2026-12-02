function double(value)
    return value * 2
end

function apply_twice(callback, value)
    return callback(callback(value))
end

function main()
    operation = double
    println(apply_twice(operation, 7))
    println(apply_twice((value) -> value + 3, 7))
end

main()
