program draw_until_ten
    implicit none
    integer(8) :: chosen, other
    do while (.true.)
        chosen = ut_random_below2(20_8)
        write (*, '(I0)') chosen
        if (chosen == 10) then
            exit
        end if
        other = ut_random_below2(20_8)
        write (*, '(I0)') other
    end do
contains
    ! Universal Translator bounded random operation: ut_random_below2
    integer(8) function ut_random_below2(limit) result(draw)
#ifdef UT_REPLAY_RANDOM
        use, intrinsic :: iso_c_binding, only: c_int64_t
#endif
        integer(8), intent(in) :: limit
#ifdef UT_REPLAY_RANDOM
        interface
            function replay(bound) bind(C, name="ut_host_random_below") result(value)
                import :: c_int64_t
                integer(c_int64_t), value :: bound
                integer(c_int64_t) :: value
            end function replay
        end interface
        draw = int(replay(int(limit, c_int64_t)), kind=8)
#else
        real(8) :: sample
        integer(8) :: ceiling, candidate
        if (limit < 1 .or. limit > 2147483647_8) error stop 'invalid bounded random draw'
        ceiling = 2147483648_8 - mod(2147483648_8, limit)
        do
            call random_number(sample)
            candidate = int(sample * 2147483648.0_8, kind=8)
            if (candidate < ceiling) exit
        end do
        draw = mod(candidate, limit)
#endif
    end function ut_random_below2
end program draw_until_ten
