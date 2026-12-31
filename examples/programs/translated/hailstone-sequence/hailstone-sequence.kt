// Hailstone sequence in Kotlin: count the steps to reach 1

fun hailstoneSteps(number: Long): Long {
    var number = number
    var steps = 0L
    while (number != 1L) {
        if (number % 2L == 0L) {
            number /= 2L
        } else {
            number = 3L * number + 1L
        }
        steps += 1L
    }
    return steps
}

fun main() {
    for (number in 1L until 11L) {
        println("${number} takes ${hailstoneSteps(number)} steps")
    }
}
