program main
    use common_library
    implicit none
    integer(8) :: first
    integer(8) :: second

    first = ut_obj_new436f756e746572(3_8)
    second = ut_obj_new436f756e746572(7_8)
    call ut_object_discard(ut_obj_call696e637265617365(first, 2_8))
    print '(*(g0))', ut_obj_call72656164(first)
    print '(*(g0))', ut_obj_call72656164(second)

contains

    recursive integer(8) function ut_obj_new436f756e746572(value_) result(ut_obj_new436f756e746572_result)
        integer(8), value :: value_
        integer(8) :: ut_obj_self

        ut_obj_self = map_create()
        call map_set(ut_obj_self, 'tag', 0_8)
        call map_set(ut_obj_self, '.value', value_)
        ut_obj_new436f756e746572_result = ut_obj_self
        return
    end function ut_obj_new436f756e746572

    recursive integer(8) function ut_obj_body0v696e637265617365(ut_obj_self, amount) result(ut_obj_body0v696e637265617365_result)
        integer(8), value :: ut_obj_self
        integer(8), value :: amount

        call map_set(ut_obj_self, '.value', map_get(ut_obj_self, '.value') + amount)
        ut_obj_body0v696e637265617365_result = 0
        return
    end function ut_obj_body0v696e637265617365

    recursive integer(8) function ut_obj_body0r72656164(ut_obj_self) result(ut_obj_body0r72656164_result)
        integer(8), value :: ut_obj_self

        ut_obj_body0r72656164_result = map_get(ut_obj_self, '.value')
        return
    end function ut_obj_body0r72656164

    recursive integer(8) function ut_obj_call696e637265617365(ut_obj_self, ut_obj_arg1) result(ut_obj_call696e637265617365_result)
        integer(8), value :: ut_obj_self
        integer(8), value :: ut_obj_arg1

        if (map_get(ut_obj_self, 'tag') == 0) then
            ut_obj_call696e637265617365_result = ut_obj_body0v696e637265617365(ut_obj_self, ut_obj_arg1)
            return
        end if
        ut_obj_call696e637265617365_result = map_get(ut_obj_self, 'missing method')
        return
    end function ut_obj_call696e637265617365

    recursive integer(8) function ut_obj_call72656164(ut_obj_self) result(ut_obj_call72656164_result)
        integer(8), value :: ut_obj_self

        if (map_get(ut_obj_self, 'tag') == 0) then
            ut_obj_call72656164_result = ut_obj_body0r72656164(ut_obj_self)
            return
        end if
        ut_obj_call72656164_result = map_get(ut_obj_self, 'missing method')
        return
    end function ut_obj_call72656164
end program main
