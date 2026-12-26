! Copy the entire input file to a new file without changing its bytes.

program main
    use common_library
    implicit none
    character(len=:), allocatable :: contents

    contents = read_file('input.txt')
    call write_file('output.txt', contents)
end program main
