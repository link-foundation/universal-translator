object Main {
    def ut_obj_new537175617265(side: Long): CommonLibrary.UtMap = {
        val ut_obj_self = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(ut_obj_self, "tag", 0)
        CommonLibrary.mapSet(ut_obj_self, ".side", side)
        return ut_obj_self
    }

    def ut_obj_body0r61726561(ut_obj_self: CommonLibrary.UtMap): Long = {
        return CommonLibrary.mapGet(ut_obj_self, ".side") * CommonLibrary.mapGet(ut_obj_self, ".side")
    }

    def ut_obj_new52656374616e676c65(width: Long, height: Long): CommonLibrary.UtMap = {
        val ut_obj_self = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(ut_obj_self, "tag", 1)
        CommonLibrary.mapSet(ut_obj_self, ".width", width)
        CommonLibrary.mapSet(ut_obj_self, ".height", height)
        return ut_obj_self
    }

    def ut_obj_body1r61726561(ut_obj_self: CommonLibrary.UtMap): Long = {
        return CommonLibrary.mapGet(ut_obj_self, ".width") * CommonLibrary.mapGet(ut_obj_self, ".height")
    }

    def ut_obj_call61726561(ut_obj_self: CommonLibrary.UtMap): Long = {
        if (CommonLibrary.mapGet(ut_obj_self, "tag") == 0) {
            return ut_obj_body0r61726561(ut_obj_self)
        }
        if (CommonLibrary.mapGet(ut_obj_self, "tag") == 1) {
            return ut_obj_body1r61726561(ut_obj_self)
        }
        return CommonLibrary.mapGet(ut_obj_self, "missing method")
    }

    def showArea(shape: CommonLibrary.UtMap): Unit = {
        println(ut_obj_call61726561(shape))
    }

    def main(args: Array[String]): Unit = {
        showArea(ut_obj_new537175617265(4))
        showArea(ut_obj_new52656374616e676c65(4, 5))
    }
}
