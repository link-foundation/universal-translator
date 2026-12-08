// Universal Translator bounded random operation: ut_random_below2
@groovy.transform.Field private static java.util.Random ut_random_below2_source = new java.util.Random()
long ut_random_below2(long limit) {
    if (limit < 1 || limit > Integer.MAX_VALUE) {
        throw new IllegalArgumentException("Invalid bounded random draw")
    }
    return ut_random_below2_source.nextInt((int) limit)
}

while (true) {
    def first = ut_random_below2(20)
    println(first)
    if (first == 10) {
        break
    }
    println(ut_random_below2(20))
}
