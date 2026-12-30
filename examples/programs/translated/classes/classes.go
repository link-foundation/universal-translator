package main

import "fmt"

func ut_obj_new436f756e746572(value int) utMap {
	ut_obj_self := utMapCreate()
	utMapSet(ut_obj_self, "tag", 0)
	utMapSet(ut_obj_self, ".value", value)
	return ut_obj_self
}

func ut_obj_body0v696e637265617365(ut_obj_self utMap, amount int) int {
	utMapSet(ut_obj_self, ".value", (utMapGet(ut_obj_self, ".value") + amount))
	return 0
}

func ut_obj_body0r72656164(ut_obj_self utMap) int {
	return utMapGet(ut_obj_self, ".value")
}

func ut_obj_call696e637265617365(ut_obj_self utMap, ut_obj_arg1 int) int {
	if utMapGet(ut_obj_self, "tag") == 0 {
		return ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1)
	}
	return utMapGet(ut_obj_self, "missing method")
}

func ut_obj_call72656164(ut_obj_self utMap) int {
	if utMapGet(ut_obj_self, "tag") == 0 {
		return ut_obj_body0r72656164(ut_obj_self)
	}
	return utMapGet(ut_obj_self, "missing method")
}

func main() {
	first := ut_obj_new436f756e746572(3)
	second := ut_obj_new436f756e746572(7)
	ut_obj_call696e637265617365(first, 2)
	fmt.Println(ut_obj_call72656164(first))
	fmt.Println(ut_obj_call72656164(second))
}
