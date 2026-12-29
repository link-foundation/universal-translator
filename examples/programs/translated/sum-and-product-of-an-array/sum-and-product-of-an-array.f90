! Sum and product of an array in Fortran

program main
    implicit none
    integer(8), allocatable, dimension(:) :: numbers
    integer(8) :: total
    integer(8) :: product_
    integer(8) :: index

    numbers = [1_8, 2_8, 3_8, 4_8, 5_8]
    total = 0
    product_ = 1
    do index = 0, size(numbers, kind=8) - 1
        total = total + numbers(index + 1)
        product_ = product_ * numbers(index + 1)
    end do
    print '(*(g0))', 'Sum: ', total
    print '(*(g0))', 'Product: ', product_
end program main
