source("common_library.R")

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

ut_obj_new436f756e746572 <- function(value) {
    ut_obj_self <- map_create()
    map_set(ut_obj_self, "tag", 0L)
    map_set(ut_obj_self, ".value", value)
    return(ut_obj_self)
}

ut_obj_body0v696e637265617365 <- function(ut_obj_self, amount) {
    map_set(ut_obj_self, ".value", (map_get(ut_obj_self, ".value") + amount))
    return(0L)
}

ut_obj_body0r72656164 <- function(ut_obj_self) {
    return(map_get(ut_obj_self, ".value"))
}

ut_obj_call696e637265617365 <- function(ut_obj_self, ut_obj_arg1) {
    if (map_get(ut_obj_self, "tag") == 0L) {
        return(ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1))
    }
    return(map_get(ut_obj_self, "missing method"))
}

ut_obj_call72656164 <- function(ut_obj_self) {
    if (map_get(ut_obj_self, "tag") == 0L) {
        return(ut_obj_body0r72656164(ut_obj_self))
    }
    return(map_get(ut_obj_self, "missing method"))
}

first <- ut_obj_new436f756e746572(3L)
second <- ut_obj_new436f756e746572(7L)
invisible(ut_obj_call696e637265617365(first, 2L))
cat(ut_integer_text(ut_obj_call72656164(first)), "\n", sep = "")
cat(ut_integer_text(ut_obj_call72656164(second)), "\n", sep = "")
