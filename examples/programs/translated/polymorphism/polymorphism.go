package main

import "fmt"

func ut_obj_new537175617265(side int) utMap {
	ut_obj_self := utMapCreate()
	utMapSet(ut_obj_self, "tag", 0)
	utMapSet(ut_obj_self, ".side", side)
	return ut_obj_self
}

func ut_obj_body0r61726561(ut_obj_self utMap) int {
	return utMapGet(ut_obj_self, ".side") * utMapGet(ut_obj_self, ".side")
}

func ut_obj_new52656374616e676c65(width int, height int) utMap {
	ut_obj_self := utMapCreate()
	utMapSet(ut_obj_self, "tag", 1)
	utMapSet(ut_obj_self, ".width", width)
	utMapSet(ut_obj_self, ".height", height)
	return ut_obj_self
}

func ut_obj_body1r61726561(ut_obj_self utMap) int {
	return utMapGet(ut_obj_self, ".width") * utMapGet(ut_obj_self, ".height")
}

func ut_obj_call61726561(ut_obj_self utMap) int {
	if utMapGet(ut_obj_self, "tag") == 0 {
		return ut_obj_body0r61726561(ut_obj_self)
	}
	if utMapGet(ut_obj_self, "tag") == 1 {
		return ut_obj_body1r61726561(ut_obj_self)
	}
	return utMapGet(ut_obj_self, "missing method")
}

func showArea(shape utMap) {
	fmt.Println(ut_obj_call61726561(shape))
}

func main() {
	showArea(ut_obj_new537175617265(4))
	showArea(ut_obj_new52656374616e676c65(4, 5))
}
