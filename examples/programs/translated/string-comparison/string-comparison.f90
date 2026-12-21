! Compare texts in Unicode scalar order

program main
    implicit none

    print '(*(g0))', ut_scalar_compare('😀', '')
    print '(*(g0))', ut_scalar_compare('cat', 'catalog')
    print '(*(g0))', ut_scalar_compare('café', 'café')
    print '(*(g0))', ut_scalar_compare('é', 'é')

contains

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
