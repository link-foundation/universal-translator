! Greatest element of a list in Fortran

program main
    implicit none
    integer(8), allocatable, dimension(:) :: numbers
    integer(8) :: greatest
    integer(8) :: index
    integer(8) :: number

    numbers = [17_8, 4_8, 93_8, 28_8, 65_8, 3_8, 80_8]
    greatest = numbers(1)
    do index = 0, size(numbers, kind=8) - 1
        number = numbers(index + 1)
        if (number > greatest) then
            greatest = number
        end if
    end do
    print '(*(g0))', 'The greatest element is ', greatest
end program main
