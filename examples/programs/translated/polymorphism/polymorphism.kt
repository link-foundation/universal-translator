fun ut_obj_new537175617265(side: Int): UtMap {
    val ut_obj_self = utMapCreate()
    utMapSet(ut_obj_self, "tag", 0)
    utMapSet(ut_obj_self, ".side", side)
    return ut_obj_self
}

fun ut_obj_body0r61726561(ut_obj_self: UtMap): Int {
    return utMapGet(ut_obj_self, ".side") * utMapGet(ut_obj_self, ".side")
}

fun ut_obj_new52656374616e676c65(width: Int, height: Int): UtMap {
    val ut_obj_self = utMapCreate()
    utMapSet(ut_obj_self, "tag", 1)
    utMapSet(ut_obj_self, ".width", width)
    utMapSet(ut_obj_self, ".height", height)
    return ut_obj_self
}

fun ut_obj_body1r61726561(ut_obj_self: UtMap): Int {
    return utMapGet(ut_obj_self, ".width") * utMapGet(ut_obj_self, ".height")
}

fun ut_obj_call61726561(ut_obj_self: UtMap): Int {
    if (utMapGet(ut_obj_self, "tag") == 0) {
        return ut_obj_body0r61726561(ut_obj_self)
    }
    if (utMapGet(ut_obj_self, "tag") == 1) {
        return ut_obj_body1r61726561(ut_obj_self)
    }
    return utMapGet(ut_obj_self, "missing method")
}

fun showArea(shape: UtMap): Unit {
    println(ut_obj_call61726561(shape))
}

fun main() {
    showArea(ut_obj_new537175617265(4))
    showArea(ut_obj_new52656374616e676c65(4, 5))
}
