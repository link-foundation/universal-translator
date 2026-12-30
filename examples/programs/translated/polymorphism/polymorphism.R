source("common_library.R")

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

ut_obj_new537175617265 <- function(side) {
    ut_obj_self <- map_create()
    map_set(ut_obj_self, "tag", 0L)
    map_set(ut_obj_self, ".side", side)
    return(ut_obj_self)
}

ut_obj_body0r61726561 <- function(ut_obj_self) {
    return(map_get(ut_obj_self, ".side") * map_get(ut_obj_self, ".side"))
}

ut_obj_new52656374616e676c65 <- function(width, height) {
    ut_obj_self <- map_create()
    map_set(ut_obj_self, "tag", 1L)
    map_set(ut_obj_self, ".width", width)
    map_set(ut_obj_self, ".height", height)
    return(ut_obj_self)
}

ut_obj_body1r61726561 <- function(ut_obj_self) {
    return(map_get(ut_obj_self, ".width") * map_get(ut_obj_self, ".height"))
}

ut_obj_call61726561 <- function(ut_obj_self) {
    if (map_get(ut_obj_self, "tag") == 0L) {
        return(ut_obj_body0r61726561(ut_obj_self))
    }
    if (map_get(ut_obj_self, "tag") == 1L) {
        return(ut_obj_body1r61726561(ut_obj_self))
    }
    return(map_get(ut_obj_self, "missing method"))
}

show_area <- function(shape) {
    cat(ut_integer_text(ut_obj_call61726561(shape)), "\n", sep = "")
}

show_area(ut_obj_new537175617265(4L))
show_area(ut_obj_new52656374616e676c65(4L, 5L))
