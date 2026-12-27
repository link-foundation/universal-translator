! Check if a text reads the same in both directions

program main
    implicit none

    print '(*(g0))', palindrome('😀a😀')
    print '(*(g0))', palindrome('😀ab')
    print '(*(g0))', palindrome('')

contains

    recursive function palindrome(input) result(palindrome_result)
        character(len=*), intent(in) :: input
        character(len=:), allocatable :: palindrome_result
        integer(8) :: size_
        integer(8) :: index
        character(len=:), allocatable :: first
        character(len=:), allocatable :: last

        size_ = ut_scalar_length(input)
        do index = 0, size_ - 1
            first = ut_scalar_at(input, index)
            last = ut_scalar_at(input, size_ - index - 1_8)
            if (ut_scalar_compare(first, last) /= 0) then
                palindrome_result = 'no'
                return
            end if
        end do
        palindrome_result = 'yes'
        return
    end function palindrome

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

    ! Universal Translator Unicode scalar operation: ut_scalar_at
    function ut_scalar_at(text, index) result(item)
        character(len=*), intent(in) :: text
        integer(8), intent(in) :: index
        character(len=:), allocatable :: item
        integer(8) :: pos, first, scalar, octet
        item = ''
        if (index < 0_8) return
        first = 0_8
        scalar = -1_8
        do pos = 1_8, len(text, kind=8)
            octet = iachar(text(pos:pos), kind=8)
            if (octet >= 128_8 .and. octet < 192_8) cycle
            if (first /= 0_8) exit
            scalar = scalar + 1_8
            if (scalar == index) first = pos
        end do
        if (first /= 0_8) item = text(first:pos-1)
    end function ut_scalar_at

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
