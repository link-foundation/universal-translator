class Main {
    static Object ut_obj_new537175617265(int side) {
        Object ut_obj_self = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(ut_obj_self, "tag", 0);
        CommonLibrary.mapSet(ut_obj_self, ".side", side);
        return ut_obj_self;
    }

    static int ut_obj_body0r61726561(Object ut_obj_self) {
        return CommonLibrary.mapGet(ut_obj_self, ".side") * CommonLibrary.mapGet(ut_obj_self, ".side");
    }

    static Object ut_obj_new52656374616e676c65(int width, int height) {
        Object ut_obj_self = CommonLibrary.mapCreate();
        CommonLibrary.mapSet(ut_obj_self, "tag", 1);
        CommonLibrary.mapSet(ut_obj_self, ".width", width);
        CommonLibrary.mapSet(ut_obj_self, ".height", height);
        return ut_obj_self;
    }

    static int ut_obj_body1r61726561(Object ut_obj_self) {
        return CommonLibrary.mapGet(ut_obj_self, ".width") * CommonLibrary.mapGet(ut_obj_self, ".height");
    }

    static int ut_obj_call61726561(Object ut_obj_self) {
        if (CommonLibrary.mapGet(ut_obj_self, "tag") == 0) {
            return ut_obj_body0r61726561(ut_obj_self);
        }
        if (CommonLibrary.mapGet(ut_obj_self, "tag") == 1) {
            return ut_obj_body1r61726561(ut_obj_self);
        }
        return CommonLibrary.mapGet(ut_obj_self, "missing method");
    }

    static void showArea(Object shape) {
        System.out.println(ut_obj_call61726561(shape));
    }

    public static void main(String[] args) {
        showArea(ut_obj_new537175617265(4));
        showArea(ut_obj_new52656374616e676c65(4, 5));
    }
}
