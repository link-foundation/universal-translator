program main
    use common_library
    implicit none
    integer(8) :: add_six
    integer(8) :: add_ten

    add_six = make_adder(3_8)
    add_ten = make_adder(5_8)
    print '(*(g0))', ut_fn_apply(add_six, 10_8)
    print '(*(g0))', ut_fn_apply(add_ten, 10_8)
    print '(*(g0))', ut_fn_apply(add_six, 20_8)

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

    recursive integer(8) function ut_fn_eval0(ut_fn_env, value_) result(ut_fn_eval0_result)
        integer(8), value :: ut_fn_env
        integer(8), value :: value_

        ut_fn_eval0_result = value_ + map_get(ut_fn_env, '0') * map_get(ut_fn_env, '1')
        return
    end function ut_fn_eval0

    recursive integer(8) function make_adder(offset) result(make_adder_result)
        integer(8), value :: offset
        integer(8) :: scale_
        integer(8) :: add

        scale_ = 2
        add = ut_fn_make0(offset, scale_)
        make_adder_result = add
        return
    end function make_adder
end program main
