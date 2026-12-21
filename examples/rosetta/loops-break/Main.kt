// Universal Translator bounded random operation: ut_random_below2
private var ut_random_below2_source: java.util.Random = java.util.Random()
fun ut_random_below2(limit: Int): Int = ut_random_below2_source.nextInt(limit)

fun main() {
    while (true) {
        val first = ut_random_below2(20)
        println(first)
        if (first == 10) {
            break
        }
        val second = ut_random_below2(20)
        println(second)
    }
}
