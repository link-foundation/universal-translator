class Main {
    static Object ut_obj_new436f756e746572(int value) {
        Object ut_obj_self = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(ut_obj_self, "tag", 0);
        CommonLibrary.mapSet(ut_obj_self, ".value", value);
        return ut_obj_self;
    }

    static int ut_obj_body0v696e637265617365(Object ut_obj_self, int amount) {
        CommonLibrary.mapSet(ut_obj_self, ".value", (CommonLibrary.mapGet(ut_obj_self, ".value") + amount));
        return 0;
    }

    static int ut_obj_body0r72656164(Object ut_obj_self) {
        return CommonLibrary.mapGet(ut_obj_self, ".value");
    }

    static int ut_obj_call696e637265617365(Object ut_obj_self, int ut_obj_arg1) {
        if (CommonLibrary.mapGet(ut_obj_self, "tag") == 0) {
            return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1);
        }
        return CommonLibrary.mapGet(ut_obj_self, "missing method");
    }

    static int ut_obj_call72656164(Object ut_obj_self) {
        if (CommonLibrary.mapGet(ut_obj_self, "tag") == 0) {
            return ut_obj_body0r72656164(ut_obj_self);
        }
        return CommonLibrary.mapGet(ut_obj_self, "missing method");
    }

    public static void main(String[] args) {
        Object first = ut_obj_new436f756e746572(3);
        Object second = ut_obj_new436f756e746572(7);
        ut_obj_call696e637265617365(first, 2);
        System.out.println(ut_obj_call72656164(first));
        System.out.println(ut_obj_call72656164(second));
    }
}
