long square(long value) {
    return value * value
}

long addOne(long value) {
    return value + 1
}

groovy.lang.Closure compose(groovy.lang.Closure outer, groovy.lang.Closure inner) {
    return { value ->
        return outer.call(inner.call(value))
    }
}

groovy.lang.Closure squareAfterAdd = compose(this.&square, this.&addOne)
groovy.lang.Closure addAfterSquare = compose(this.&addOne, this.&square)
println(squareAfterAdd.call(4))
println(addAfterSquare.call(4))
println(compose(squareAfterAdd, addAfterSquare).call(2))
