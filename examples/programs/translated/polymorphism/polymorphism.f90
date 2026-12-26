program main
    use common_library
    implicit none

    call show_area(ut_obj_new537175617265(4_8))
    call show_area(ut_obj_new52656374616e676c65(4_8, 5_8))

contains

    recursive integer(8) function ut_obj_new537175617265(side) result(ut_obj_new537175617265_result)
        integer(8), value :: side
        integer(8) :: ut_obj_self

        ut_obj_self = map_create()
        call map_set(ut_obj_self, 'tag', 0_8)
        call map_set(ut_obj_self, '.side', side)
        ut_obj_new537175617265_result = ut_obj_self
        return
    end function ut_obj_new537175617265

    recursive integer(8) function ut_obj_body0r61726561(ut_obj_self) result(ut_obj_body0r61726561_result)
        integer(8), value :: ut_obj_self

        ut_obj_body0r61726561_result = map_get(ut_obj_self, '.side') * map_get(ut_obj_self, '.side')
        return
    end function ut_obj_body0r61726561

    recursive integer(8) function ut_obj_new52656374616e676c65(width, height) result(ut_obj_new52656374616e676c65_result)
        integer(8), value :: width
        integer(8), value :: height
        integer(8) :: ut_obj_self

        ut_obj_self = map_create()
        call map_set(ut_obj_self, 'tag', 1_8)
        call map_set(ut_obj_self, '.width', width)
        call map_set(ut_obj_self, '.height', height)
        ut_obj_new52656374616e676c65_result = ut_obj_self
        return
    end function ut_obj_new52656374616e676c65

    recursive integer(8) function ut_obj_body1r61726561(ut_obj_self) result(ut_obj_body1r61726561_result)
        integer(8), value :: ut_obj_self

        ut_obj_body1r61726561_result = map_get(ut_obj_self, '.width') * map_get(ut_obj_self, '.height')
        return
    end function ut_obj_body1r61726561

    recursive integer(8) function ut_obj_call61726561(ut_obj_self) result(ut_obj_call61726561_result)
        integer(8), value :: ut_obj_self

        if (map_get(ut_obj_self, 'tag') == 0) then
            ut_obj_call61726561_result = ut_obj_body0r61726561(ut_obj_self)
            return
        end if
        if (map_get(ut_obj_self, 'tag') == 1) then
            ut_obj_call61726561_result = ut_obj_body1r61726561(ut_obj_self)
            return
        end if
        ut_obj_call61726561_result = map_get(ut_obj_self, 'missing method')
        return
    end function ut_obj_call61726561

    recursive subroutine show_area(shape)
        integer(8), value :: shape

        print '(*(g0))', ut_obj_call61726561(shape)
    end subroutine show_area
end program main
