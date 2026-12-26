program main
    use common_library
    implicit none
    integer(8) :: operation

    operation = ut_fn_make1()
    print '(*(g0))', apply_twice(operation, 7_8)
    print '(*(g0))', apply_twice(ut_fn_make0(), 7_8)

contains

    recursive integer(8) function ut_fn_apply(ut_fn_env, ut_fn_arg) result(ut_fn_apply_result)
        integer(8), value :: ut_fn_env
        integer(8), value :: ut_fn_arg

        if (map_get(ut_fn_env, 'tag') == 0) then
            ut_fn_apply_result = ut_fn_eval0(ut_fn_env, ut_fn_arg)
            return
        end if
        if (map_get(ut_fn_env, 'tag') == 1) then
            ut_fn_apply_result = double(ut_fn_arg)
            return
        end if
        ut_fn_apply_result = 0
        return
    end function ut_fn_apply

    recursive integer(8) function ut_fn_make0() result(ut_fn_make0_result)
        integer(8) :: ut_fn_env

        ut_fn_env = map_create()
        call map_set(ut_fn_env, 'tag', 0_8)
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

    recursive integer(8) function ut_fn_eval0(ut_fn_env, value_) result(ut_fn_eval0_result)
        integer(8), value :: ut_fn_env
        integer(8), value :: value_

        ut_fn_eval0_result = value_ + 3
        return
    end function ut_fn_eval0

    recursive integer(8) function double(value_) result(double_result)
        integer(8), value :: value_

        double_result = value_ * 2
        return
    end function double

    recursive integer(8) function apply_twice(callback, value_) result(apply_twice_result)
        integer(8), value :: callback
        integer(8), value :: value_

        apply_twice_result = ut_fn_apply(callback, ut_fn_apply(callback, value_))
        return
    end function apply_twice
end program main
