! Loops/Foreach in Fortran: print every element of a collection

program main
    implicit none
    integer(8), allocatable, dimension(:) :: numbers
    integer(8) :: index
    integer(8) :: number

    numbers = [1_8, 1_8, 2_8, 3_8, 5_8, 8_8, 13_8, 21_8]
    do index = 0, size(numbers, kind=8) - 1
        number = numbers(index + 1)
        print '(*(g0))', number
    end do
end program main
