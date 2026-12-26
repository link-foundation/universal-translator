program main
    use common_library
    implicit none

    call apply_to_each(ut_fn_make0())

contains

    recursive integer(8) function ut_fn_apply(ut_fn_env, ut_fn_arg) result(ut_fn_apply_result)
        integer(8), value :: ut_fn_env
        integer(8), value :: ut_fn_arg

        if (map_get(ut_fn_env, 'tag') == 0) then
            ut_fn_apply_result = ut_fn_eval0(ut_fn_env, ut_fn_arg)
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

    recursive integer(8) function ut_fn_eval0(ut_fn_env, value_) result(ut_fn_eval0_result)
        integer(8), value :: ut_fn_env
        integer(8), value :: value_

        ut_fn_eval0_result = value_ * 3
        return
    end function ut_fn_eval0

    recursive subroutine apply_to_each(callback)
        integer(8), value :: callback
        integer(8), allocatable, dimension(:) :: values
        integer(8) :: index
        integer(8) :: value_

        values = [1, 2, 3]
        do index = 0, size(values, kind=8) - 1
            value_ = values(index + 1)
            print '(*(g0))', ut_fn_apply(callback, value_)
        end do
    end subroutine apply_to_each
end program main
