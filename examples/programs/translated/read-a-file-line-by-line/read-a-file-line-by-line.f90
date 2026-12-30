! Print each line of a UTF-8 file.

program main
    use common_library
    implicit none
    type(ut_key), allocatable, dimension(:) :: lines
    integer(8) :: index
    character(len=:), allocatable :: line

    lines = read_file_lines('input.txt')
    do index = 0, size(lines, kind=8) - 1
        line = ut_map_key_text(lines(index + 1))
        print '(*(g0))', line
    end do
end program main
