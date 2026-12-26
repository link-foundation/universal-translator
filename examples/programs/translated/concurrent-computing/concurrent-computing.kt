fun count(): Int {
    return 6 * 7
}

fun double(): Int {
    return 2 * 11
}

fun startCount(): UtThreadHandle {
    return utThreadStart(::count)
}

fun collect(worker: UtThreadHandle): Int {
    return utThreadJoin(worker)
}

fun main() {
    val first = startCount()
    val second = utThreadStart(::double)
    println(collect(first))
    println(utThreadJoin(second))
}
