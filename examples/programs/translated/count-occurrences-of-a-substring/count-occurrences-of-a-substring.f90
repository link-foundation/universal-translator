! Count non-overlapping occurrences of a substring

program main
    implicit none

    print '(*(g0))', occurrences('😀a😀a😀', '😀a')
    print '(*(g0))', occurrences('aaaaa', 'aa')
    print '(*(g0))', occurrences('😀', '')

contains

    recursive integer(8) function occurrences(haystack, needle) result(occurrences_result)
        character(len=*), intent(in) :: haystack
        character(len=*), intent(in) :: needle
        integer(8) :: width
        integer(8) :: count_
        integer(8) :: index
        integer(8) :: size_

        width = ut_scalar_length(needle)
        if (width == 0) then
            occurrences_result = 0
            return
        end if
        count_ = 0
        index = 0
        size_ = ut_scalar_length(haystack)
        do while (index + width <= size_)
            if (ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0) then
                count_ = count_ + 1
                index = index + width
            else
                index = index + 1
            end if
        end do
        occurrences_result = count_
        return
    end function occurrences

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

    ! Universal Translator Unicode scalar operation: ut_scalar_compare
    integer(8) function ut_scalar_compare(left, right) result(order)
        character(len=*), intent(in) :: left, right
        integer(8) :: pos, delta
        do pos = 1_8, min(len(left, kind=8), len(right, kind=8))
            delta = iachar(left(pos:pos), kind=8) - iachar(right(pos:pos), kind=8)
            if (delta /= 0_8) then
                order = sign(1_8, delta)
                return
            end if
        end do
        delta = len(left, kind=8) - len(right, kind=8)
        order = merge(0_8, sign(1_8, delta), delta == 0_8)
    end function ut_scalar_compare
end program main
