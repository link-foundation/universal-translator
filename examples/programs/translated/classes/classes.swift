func ut_obj_new436f756e746572(_ value: Int) -> UtMap {
    let ut_obj_self = utMapCreate()
    utMapSet(ut_obj_self, "tag", 0)
    utMapSet(ut_obj_self, ".value", value)
    return ut_obj_self
}

func ut_obj_body0v696e637265617365(_ ut_obj_self: UtMap, _ amount: Int) -> Int {
    var ut_obj_self = ut_obj_self
    utMapSet(ut_obj_self, ".value", (utMapGet(ut_obj_self, ".value") + amount))
    return 0
}

func ut_obj_body0r72656164(_ ut_obj_self: UtMap) -> Int {
    return utMapGet(ut_obj_self, ".value")
}

func ut_obj_call696e637265617365(_ ut_obj_self: UtMap, _ ut_obj_arg1: Int) -> Int {
    if utMapGet(ut_obj_self, "tag") == 0 {
        return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1)
    }
    return utMapGet(ut_obj_self, "missing method")
}

func ut_obj_call72656164(_ ut_obj_self: UtMap) -> Int {
    if utMapGet(ut_obj_self, "tag") == 0 {
        return ut_obj_body0r72656164(ut_obj_self)
    }
    return utMapGet(ut_obj_self, "missing method")
}

let first = ut_obj_new436f756e746572(3)
let second = ut_obj_new436f756e746572(7)
ut_obj_call696e637265617365(first, 2)
print(ut_obj_call72656164(first))
print(ut_obj_call72656164(second))
