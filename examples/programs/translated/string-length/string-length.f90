! Count the scalar values in a text

program main
    implicit none
    character(len=:), allocatable :: input

    input = 'a😀é'
    print '(*(g0))', ut_scalar_length(input)
    print '(*(g0))', ut_scalar_length('')

contains

    ! Universal Translator Unicode scalar operation: ut_scalar_length
    integer(8) function ut_scalar_length(text) result(scalars)
        character(len=*), intent(in) :: text
        integer(8) :: index, octet
        scalars = 0_8
        do index = 1_8, len(text, kind=8)
            octet = iachar(text(index:index), kind=8)
            if (octet < 128_8 .or. octet >= 192_8) scalars = scalars + 1_8
        end do
    end function ut_scalar_length
end program main
