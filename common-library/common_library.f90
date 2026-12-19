! Standard streams and byte files for Fortran.
module common_library
    implicit none

contains

    ! Formatted Fortran input discards bare CR and trailing blanks. Use the
    ! same raw stream for every call and remove only LF or a final CRLF.
    function read_line() result(line)
        use iso_c_binding, only: c_int
        character(len=:), allocatable :: line, buffer, larger
        integer(c_int) :: octet
        integer(8) :: used
        interface
            function get_byte() bind(c, name='getchar') result(value)
                import c_int
                integer(c_int) :: value
            end function
        end interface

        used = 0
        allocate(character(len=128) :: buffer)
        do
            octet = get_byte()
            if (octet < 0) exit
            if (octet == 10) then
                if (used > 0) then
                    if (buffer(used:used) == achar(13)) used = used - 1
                end if
                exit
            end if
            if (used == len(buffer, kind=8)) then
                allocate(character(len=used*2) :: larger)
                larger(:used) = buffer
                call move_alloc(larger, buffer)
            end if
            used = used + 1
            buffer(used:used) = achar(octet)
        end do
        line = buffer(:used)
    end function read_line

    function read_file_bytes(path) result(values)
        character(len=*), intent(in) :: path
        integer(8), allocatable :: values(:)
        character(len=:), allocatable :: bytes
        integer :: unit
        integer(8) :: count, index
        open(newunit=unit, file=path, status='old', access='stream', form='unformatted', action='read')
        inquire(unit=unit, size=count)
        allocate(character(len=count) :: bytes)
        if (count > 0) read(unit) bytes
        close(unit)
        allocate(values(count))
        do index = 1, count
            values(index) = iachar(bytes(index:index), kind=8)
        end do
    end function read_file_bytes

    subroutine write_file_bytes(path, values)
        character(len=*), intent(in) :: path
        integer(8), intent(in) :: values(:)
        character(len=:), allocatable :: bytes
        integer :: unit
        integer(8) :: index
        allocate(character(len=size(values, kind=8)) :: bytes)
        do index = 1, size(values, kind=8)
            if (values(index) < 0 .or. values(index) > 255) error stop 'Invalid byte'
            bytes(index:index) = achar(int(values(index)))
        end do
        open(newunit=unit, file=path, status='replace', access='stream', form='unformatted', action='write')
        write(unit) bytes
        close(unit)
    end subroutine write_file_bytes

    subroutine print_line(text)
        character(len=*), intent(in) :: text

        print '(a)', text
    end subroutine print_line

    subroutine write_text(text)
        character(len=*), intent(in) :: text

        write (*, '(a)', advance='no') text
    end subroutine write_text

    subroutine write_integer(integer)
        integer(8), value :: integer

        write (*, '(i0)', advance='no') integer
    end subroutine write_integer

    subroutine end_line()
        print '(a)', ''
    end subroutine end_line
end module common_library
