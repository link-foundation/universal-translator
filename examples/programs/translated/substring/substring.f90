! Extract a range by scalar position

program main
    implicit none
    character(len=:), allocatable :: input

    input = 'a😀éz'
    print '(*(g0))', ut_scalar_slice(input, 1_8, 4_8)
    print '(*(g0))', ut_scalar_slice(input, -2_8, 2_8)
    print '(*(g0))', ut_scalar_slice(input, 4_8, 2_8)

contains

    ! Universal Translator Unicode scalar operation: ut_scalar_slice
    function ut_scalar_slice(text, first, last) result(part)
        character(len=*), intent(in) :: text
        integer(8), intent(in) :: first, last
        character(len=:), allocatable :: part
        integer(8) :: i, start, position, octet
        part = ''
        start = 0_8
        position = 0_8
        do i = 1_8, len(text, kind=8)
            octet = iachar(text(i:i), kind=8)
            if (octet >= 128_8 .and. octet < 192_8) cycle
            if (position >= last) exit
            if (position >= first .and. start == 0_8) start = i
            position = position + 1_8
        end do
        if (start > 0_8) part = text(start:i-1)
    end function ut_scalar_slice
end program main
