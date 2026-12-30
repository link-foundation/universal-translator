program main
    use common_library
    implicit none
    integer(8) :: square_after_add
    integer(8) :: add_after_square

    square_after_add = compose(ut_fn_make1(), ut_fn_make2())
    add_after_square = compose(ut_fn_make2(), ut_fn_make1())
    print '(*(g0))', ut_fn_apply(square_after_add, 4_8)
    print '(*(g0))', ut_fn_apply(add_after_square, 4_8)
    print '(*(g0))', ut_fn_apply(compose(square_after_add, add_after_square), 2_8)

contains

    recursive integer(8) function ut_fn_apply(ut_fn_env, ut_fn_arg) result(ut_fn_apply_result)
        integer(8), value :: ut_fn_env
        integer(8), value :: ut_fn_arg

        if (map_get(ut_fn_env, 'tag') == 0) then
            ut_fn_apply_result = ut_fn_eval0(ut_fn_env, ut_fn_arg)
            return
        end if
        if (map_get(ut_fn_env, 'tag') == 1) then
            ut_fn_apply_result = square(ut_fn_arg)
            return
        end if
        if (map_get(ut_fn_env, 'tag') == 2) then
            ut_fn_apply_result = add_one(ut_fn_arg)
            return
        end if
        ut_fn_apply_result = 0
        return
    end function ut_fn_apply

    recursive integer(8) function ut_fn_make0(ut_fn_slot0, ut_fn_slot1) result(ut_fn_make0_result)
        integer(8), value :: ut_fn_slot0
        integer(8), value :: ut_fn_slot1
        integer(8) :: ut_fn_env

        ut_fn_env = map_create()
        call map_set(ut_fn_env, 'tag', 0_8)
        call map_set(ut_fn_env, '0', ut_fn_slot0)
        call map_set(ut_fn_env, '1', ut_fn_slot1)
        ut_fn_make0_result = ut_fn_env
        return
    end function ut_fn_make0

    recursive integer(8) function ut_fn_make1() result(ut_fn_make1_result)
        integer(8) :: ut_fn_env

        ut_fn_env = map_create()
        call map_set(ut_fn_env, 'tag', 1_8)
        ut_fn_make1_result = ut_fn_env
        return
    end function ut_fn_make1

    recursive integer(8) function ut_fn_make2() result(ut_fn_make2_result)
        integer(8) :: ut_fn_env

        ut_fn_env = map_create()
        call map_set(ut_fn_env, 'tag', 2_8)
        ut_fn_make2_result = ut_fn_env
        return
    end function ut_fn_make2

    recursive integer(8) function ut_fn_eval0(ut_fn_env, value_) result(ut_fn_eval0_result)
        integer(8), value :: ut_fn_env
        integer(8), value :: value_

        ut_fn_eval0_result = ut_fn_apply(map_get(ut_fn_env, '1'), ut_fn_apply(map_get(ut_fn_env, '0'), value_))
        return
    end function ut_fn_eval0

    recursive integer(8) function square(value_) result(square_result)
        integer(8), value :: value_

        square_result = value_ * value_
        return
    end function square

    recursive integer(8) function add_one(value_) result(add_one_result)
        integer(8), value :: value_

        add_one_result = value_ + 1
        return
    end function add_one

    recursive integer(8) function compose(outer, inner) result(compose_result)
        integer(8), value :: outer
        integer(8), value :: inner

        compose_result = ut_fn_make0(inner, outer)
        return
    end function compose
end program main
