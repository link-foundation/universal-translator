! Print each command-line argument in order.

program main
    use common_library
    implicit none
    type(ut_key), allocatable, dimension(:) :: arguments_list
    integer(8) :: index
    character(len=:), allocatable :: argument

    arguments_list = process_arguments(.false.)
    do index = 0, size(arguments_list, kind=8) - 1
        argument = ut_map_key_text(arguments_list(index + 1))
        print '(*(g0))', argument
    end do
end program main
