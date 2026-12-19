! Read and print one line supplied on standard input.

program main
    use common_library
    implicit none
    character(len=:), allocatable :: line

    line = read_line()
    print '(*(g0))', line
end program main
