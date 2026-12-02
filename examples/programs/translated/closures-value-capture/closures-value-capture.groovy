groovy.lang.Closure makeAdder(long offset) {
    long scale = 2
    groovy.lang.Closure add = { value ->
        return value + offset * scale
    }
    return add
}

groovy.lang.Closure addSix = makeAdder(3)
groovy.lang.Closure addTen = makeAdder(5)
println(addSix.call(10))
println(addTen.call(10))
println(addSix.call(20))
