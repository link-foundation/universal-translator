fun ut_obj_new436f756e746572(value: Int): UtMap {
    val ut_obj_self = utMapCreate()
    utMapSet(ut_obj_self, "tag", 0)
    utMapSet(ut_obj_self, ".value", value)
    return ut_obj_self
}

fun ut_obj_body0v696e637265617365(ut_obj_self: UtMap, amount: Int): Int {
    utMapSet(ut_obj_self, ".value", (utMapGet(ut_obj_self, ".value") + amount))
    return 0
}

fun ut_obj_body0r72656164(ut_obj_self: UtMap): Int {
    return utMapGet(ut_obj_self, ".value")
}

fun ut_obj_call696e637265617365(ut_obj_self: UtMap, ut_obj_arg1: Int): Int {
    if (utMapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1)
    }
    return utMapGet(ut_obj_self, "missing method")
}

fun ut_obj_call72656164(ut_obj_self: UtMap): Int {
    if (utMapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r72656164(ut_obj_self)
    }
    return utMapGet(ut_obj_self, "missing method")
}

fun main() {
    val first = ut_obj_new436f756e746572(3)
    val second = ut_obj_new436f756e746572(7)
    ut_obj_call696e637265617365(first, 2)
    println(ut_obj_call72656164(first))
    println(ut_obj_call72656164(second))
}
