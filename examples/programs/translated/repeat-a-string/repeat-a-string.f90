program main
    implicit none

    print '(*(g0))', repeat_('ha', 5_8)
    print '(*(g0))', repeat_('*', 3_8)

contains

    ! Repeat a text a given number of times
    recursive function repeat_(text, count_) result(repeat__result)
        character(len=*), intent(in) :: text
        integer(8), value :: count_
        character(len=:), allocatable :: repeat__result
        character(len=:), allocatable :: result_
        integer(8) :: index

        result_ = ''
        do index = 0, count_ - 1
            result_ = (result_ // text)
        end do
        repeat__result = result_
        return
    end function repeat_
end program main
