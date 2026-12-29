program main
    implicit none
    integer(8) :: signed_value
    integer(8), allocatable, dimension(:) :: items
    character(len=:), allocatable :: text

    ! Find an absolute value and count the elements of an array and a string.
    signed_value = -4
    items = [1_8, 2_8, 3_8]
    text = 'a😀'
    print '(*(g0))', abs(signed_value)
    print '(*(g0))', size(items, kind=8)
    print '(*(g0))', ut_utf16_length(text)

contains

    ! Universal Translator UTF-16 operation: ut_utf16_length
    integer(8) function ut_utf16_length(text) result(units)
        character(len=*), intent(in) :: text
        integer(8) :: index, octet
        units = 0_8
        do index = 1_8, len(text, kind=8)
            octet = iachar(text(index:index), kind=8)
            if (octet < 128_8 .or. octet >= 192_8) units = units + 1_8
            if (octet >= 240_8) units = units + 1_8
        end do
    end function ut_utf16_length
end program main
