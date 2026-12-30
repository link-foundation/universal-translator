object Main {
    def ut_obj_new436f756e746572(value: Long): CommonLibrary.UtMap = {
        val ut_obj_self = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(ut_obj_self, "tag", 0)
        CommonLibrary.mapSet(ut_obj_self, ".value", value)
        return ut_obj_self
    }

    def ut_obj_body0v696e637265617365(ut_obj_self: CommonLibrary.UtMap, amount: Long): Long = {
        CommonLibrary.mapSet(ut_obj_self, ".value", (CommonLibrary.mapGet(ut_obj_self, ".value") + amount))
        return 0
    }

    def ut_obj_body0r72656164(ut_obj_self: CommonLibrary.UtMap): Long = {
        return CommonLibrary.mapGet(ut_obj_self, ".value")
    }

    def ut_obj_call696e637265617365(ut_obj_self: CommonLibrary.UtMap, ut_obj_arg1: Long): Long = {
        if (CommonLibrary.mapGet(ut_obj_self, "tag") == 0) {
            return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1)
        }
        return CommonLibrary.mapGet(ut_obj_self, "missing method")
    }

    def ut_obj_call72656164(ut_obj_self: CommonLibrary.UtMap): Long = {
        if (CommonLibrary.mapGet(ut_obj_self, "tag") == 0) {
            return ut_obj_body0r72656164(ut_obj_self)
        }
        return CommonLibrary.mapGet(ut_obj_self, "missing method")
    }

    def main(args: Array[String]): Unit = {
        val first: CommonLibrary.UtMap = ut_obj_new436f756e746572(3)
        val second: CommonLibrary.UtMap = ut_obj_new436f756e746572(7)
        ut_obj_call696e637265617365(first, 2)
        println(ut_obj_call72656164(first))
        println(ut_obj_call72656164(second))
    }
}
