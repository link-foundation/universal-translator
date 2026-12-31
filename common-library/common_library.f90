! Standard streams, process arguments and files for Fortran.
module common_library
    implicit none

    type :: ut_key
        character(:), allocatable :: text
    end type
    type, private :: ut_cell
        character(:), allocatable :: key, text
        integer(8) :: number
        real(8) :: fraction
        logical :: flag
    end type
    type, private :: ut_row
        type(ut_cell), allocatable :: entries(:)
    end type
    type(ut_row), allocatable, private :: ut_rows(:)
    private :: ut_find, ut_slot, ut_take, get_byte

    interface
        function get_byte() bind(c, name='getchar') result(value)
            use iso_c_binding, only: c_int
            integer(c_int) :: value
        end function
    end interface

    interface print_line
        module procedure print_text_line, print_integer_line
    end interface

    ! System calls are implemented in an optional submodule so ordinary
    ! programs can continue linking this file alone.
    interface
        module integer(8) function thread_start(work)
            integer(8), external :: work
        end function
        module integer(8) function thread_join(handle)
            integer(8), value :: handle
        end function
        module integer(8) function tcp_listen(host, port)
            character(*), intent(in) :: host
            class(*), intent(in) :: port
        end function
        module integer(8) function tcp_connect(host, port)
            character(*), intent(in) :: host
            class(*), intent(in) :: port
        end function
        module integer(8) function tcp_local_port(listener)
            integer(8), value :: listener
        end function
        module integer(8) function tcp_accept(listener)
            integer(8), value :: listener
        end function
        module subroutine tcp_send(stream, text)
            integer(8), value :: stream
            character(*), intent(in) :: text
        end subroutine
        module function tcp_receive(stream, count) result(text)
            integer(8), value :: stream
            class(*), intent(in) :: count
            character(:), allocatable :: text
        end function
        module subroutine tcp_close(socket)
            integer(8), value :: socket
        end subroutine
        module logical function is_file(path)
            character(*), intent(in) :: path
        end function
        module logical function is_directory(path)
            character(*), intent(in) :: path
        end function
        module logical function is_symlink(path)
            character(*), intent(in) :: path
        end function
        module subroutine make_directory(path)
            character(*), intent(in) :: path
        end subroutine
        module subroutine remove_file(path)
            character(*), intent(in) :: path
        end subroutine
        module subroutine remove_directory(path)
            character(*), intent(in) :: path
        end subroutine
        module subroutine rename_path(path, destination)
            character(*), intent(in) :: path, destination
        end subroutine
        module logical function try_truncate_file(path, length)
            character(*), intent(in) :: path
            integer(8), value :: length
        end function
        module integer(8) function file_size(path)
            character(*), intent(in) :: path
        end function
        module function real_path(path) result(text)
            character(*), intent(in) :: path
            character(:), allocatable :: text
        end function
        module function list_directory(path) result(items)
            character(*), intent(in) :: path
            type(ut_key), allocatable :: items(:)
        end function
    end interface

contains

    ! Read one UTF-8 scalar from the same buffer as read_line. Neither CR
    ! nor LF is a delimiter here. Only EOF returns a zero-length string.
    function read_character() result(text)
        use iso_c_binding, only: c_int
        character(len=:), allocatable :: text
        integer(c_int) :: octet
        integer :: width, i
        octet = get_byte()
        select case (octet)
        case (:-1)
            text = ''
            return
        case (0:127)
            width = 1
        case (194:223)
            width = 2
        case (224:239)
            width = 3
        case (240:244)
            width = 4
        case default
            error stop 'Invalid UTF-8 leading byte'
        end select
        allocate(character(len=width) :: text)
        text(1:1) = achar(octet)
        do i = 2, width
            octet = get_byte()
            if (octet < 128 .or. octet > 191) error stop 'Invalid UTF-8 continuation byte'
            text(i:i) = achar(octet)
        end do
    end function read_character

    ! Formatted Fortran input discards bare CR and trailing blanks. Use the
    ! same raw stream for every call and remove only LF or a final CRLF.
    function read_line() result(line)
        use iso_c_binding, only: c_int
        character(len=:), allocatable :: line, buffer, larger
        integer(c_int) :: octet
        integer(8) :: used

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

    ! Each element owns its own length, including trailing spaces and empty values.
    function process_arguments(include_program) result(args)
        logical, intent(in) :: include_program
        type(ut_key), allocatable :: args(:)
        integer :: first, last, i, n, status
        first = merge(0, 1, include_program)
        last = command_argument_count()
        allocate(args(first:last))
        do i = first, last
            call get_command_argument(i, length=n, status=status)
            if (status /= 0) error stop 'Cannot measure argument'
            allocate(character(len=n) :: args(i)%text)
            if (n > 0) then
                call get_command_argument(i, value=args(i)%text, status=status)
                if (status /= 0) error stop 'Cannot read argument'
            end if
        end do
    end function process_arguments

    function read_file(path) result(bytes)
        character(len=*), intent(in) :: path
        character(len=:), allocatable :: bytes
        integer :: unit
        integer(8) :: count
        open(newunit=unit, file=path, status='old', access='stream', form='unformatted', action='read')
        inquire(unit=unit, size=count)
        allocate(character(len=count) :: bytes)
        if (count > 0) read(unit) bytes
        close(unit)
    end function read_file

    function read_file_lines(path) result(lines)
        character(len=*), intent(in) :: path
        type(ut_key), allocatable :: lines(:)
        character(len=:), allocatable :: bytes
        integer(8) :: start, last, count, i, n, row
        bytes = read_file(path)
        n = len(bytes, kind=8)
        count = 0
        do i = 1, n
            if (bytes(i:i) == achar(10) .or. i == n) count = count + 1
        end do
        allocate(lines(count))
        start = 1
        row = 1
        do i = 1, n
            if (bytes(i:i) /= achar(10)) cycle
            last = i - 1
            if (last >= start) then
                if (bytes(last:last) == achar(13)) last = last - 1
            end if
            lines(row)%text = bytes(start:last)
            row = row + 1
            start = i + 1
        end do
        if (start <= n) lines(row)%text = bytes(start:n)
    end function read_file_lines

    function read_file_bytes(path) result(values)
        character(len=*), intent(in) :: path
        integer(8), allocatable :: values(:)
        character(len=:), allocatable :: bytes
        integer(8) :: count, index
        bytes = read_file(path)
        count = len(bytes, kind=8)
        allocate(values(count))
        do index = 1, count
            values(index) = iachar(bytes(index:index), kind=8)
        end do
    end function read_file_bytes

    subroutine write_file_bytes(path, values)
        character(len=*), intent(in) :: path
        integer(8), intent(in) :: values(:)
        character(len=:), allocatable :: bytes
        integer(8) :: index
        allocate(character(len=size(values, kind=8)) :: bytes)
        do index = 1, size(values, kind=8)
            if (values(index) < 0 .or. values(index) > 255) error stop 'Invalid byte'
            bytes(index:index) = achar(int(values(index)))
        end do
        call write_file(path, bytes)
    end subroutine write_file_bytes

    subroutine write_file(path, bytes)
        character(len=*), intent(in) :: path, bytes
        integer :: unit
        open(newunit=unit, file=path, status='replace', access='stream', form='unformatted', action='write')
        write(unit) bytes
        close(unit)
    end subroutine write_file

    ! POSITION='append' seeks only when opening a Fortran stream. Use the
    ! C runtime's binary append mode so each write goes to the current end.
    subroutine append_file(path, bytes)
        use iso_c_binding, only: c_char, c_ptr, c_int, c_size_t, c_null_char, c_associated
        character(len=*), intent(in) :: path, bytes
        type(c_ptr) :: stream
        integer(c_size_t) :: count, written
        integer(c_int) :: status
        interface
            function open_stream(name, mode) bind(c, name='fopen') result(handle)
                import c_char, c_ptr
                character(kind=c_char), intent(in) :: name(*), mode(*)
                type(c_ptr) :: handle
            end function
            function write_stream(data, width, length, handle) bind(c, name='fwrite') result(n)
                import c_char, c_ptr, c_size_t
                character(kind=c_char), intent(in) :: data(*)
                integer(c_size_t), value :: width, length
                type(c_ptr), value :: handle
                integer(c_size_t) :: n
            end function
            function close_stream(handle) bind(c, name='fclose') result(code)
                import c_ptr, c_int
                type(c_ptr), value :: handle
                integer(c_int) :: code
            end function
        end interface

        if (index(path, c_null_char) /= 0) error stop 'Invalid append path'
        stream = open_stream(path // c_null_char, 'ab' // c_null_char)
        if (.not. c_associated(stream)) error stop 'Cannot open file for append'
        count = len(bytes, kind=c_size_t)
        written = write_stream(bytes, 1_c_size_t, count, stream)
        status = close_stream(stream)
        if (written /= count .or. status /= 0) error stop 'Cannot append file'
    end subroutine append_file

    subroutine print_text_line(text)
        character(len=*), intent(in) :: text

        print '(a)', text
    end subroutine print_text_line

    subroutine print_integer_line(value)
        integer(8), value :: value

        print '(i0)', value
    end subroutine print_integer_line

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

    ! Integer handles index rows. Growing the storage keeps all aliases valid.
    integer(8) function map_create() result(handle)
        type(ut_row), allocatable :: larger(:)
        integer :: i
        if (.not. allocated(ut_rows)) allocate(ut_rows(0))
        handle = size(ut_rows, kind=8) + 1
        allocate(larger(handle))
        do i = 1, size(ut_rows)
            call move_alloc(ut_rows(i)%entries, larger(i)%entries)
        end do
        allocate(larger(handle)%entries(0))
        call move_alloc(larger, ut_rows)
    end function

    integer(8) function stack_create()
        stack_create = map_create()
    end function

    integer(8) function queue_create()
        queue_create = map_create()
    end function

    integer(8) function map_size(handle)
        integer(8), intent(in) :: handle
        map_size = size(ut_rows(handle)%entries, kind=8)
    end function

    integer(8) function stack_size(handle)
        integer(8), intent(in) :: handle
        stack_size = map_size(handle)
    end function

    integer(8) function queue_size(handle)
        integer(8), intent(in) :: handle
        queue_size = map_size(handle)
    end function

    integer function ut_find(handle, key) result(slot)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        do slot = 1, size(ut_rows(handle)%entries)
            associate(stored => ut_rows(handle)%entries(slot)%key)
                if (len(stored) == len(key) .and. stored == key) return
            end associate
        end do
        slot = 0
    end function

    logical function map_has(handle, key)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        map_has = ut_find(handle, key) /= 0
    end function

    function map_keys(handle) result(keys)
        integer(8), intent(in) :: handle
        type(ut_key), allocatable :: keys(:)
        character(:), allocatable :: key
        integer :: i, j, common
        allocate(keys(map_size(handle)))
        do i = 1, size(keys)
            key = ut_rows(handle)%entries(i)%key
            j = i
            do while (j > 1)
                associate(other => keys(j-1)%text)
                    common = min(len(key), len(other))
                    if (key(:common) == other(:common)) then
                        if (len(key) >= len(other)) exit
                    else if (.not. llt(key(:common), other(:common))) then
                        exit
                    end if
                end associate
                keys(j) = keys(j-1)
                j = j - 1
            end do
            keys(j)%text = key
        end do
    end function

    ! Keep each deferred-length allocation alive across a resize. Some
    ! Fortran compilers copy only the descriptors in [items, ut_key(value)].
    subroutine ut_append_text(items, value)
        type(ut_key), allocatable, intent(inout) :: items(:)
        character(*), intent(in) :: value
        type(ut_key), allocatable :: larger(:)
        integer :: i, n

        n = size(items)
        allocate(larger(n + 1))
        larger(n + 1)%text = value
        do i = 1, n
            call move_alloc(items(i)%text, larger(i)%text)
        end do
        call move_alloc(larger, items)
    end subroutine ut_append_text

    ! SPREAD can copy the descriptor of an allocatable component without
    ! copying its bytes. Allocate the text of each element independently.
    function ut_fill_text(n, value) result(items)
        integer(8), intent(in) :: n
        character(*), intent(in) :: value
        type(ut_key), allocatable :: items(:)
        integer(8) :: i

        allocate(items(n))
        do i = 1, n
            items(i)%text = value
        end do
    end function ut_fill_text

    ! Copy a variable-length function result before constructing an array element.
    function ut_make_key(value) result(item)
        character(*), intent(in) :: value
        type(ut_key) :: item
        item%text = value
    end function ut_make_key

    function ut_map_key_text(item) result(key)
        type(ut_key), intent(in) :: item
        character(:), allocatable :: key
        key = item%text
    end function

    integer function ut_slot(handle, key) result(slot)
        integer(8), intent(in) :: handle
        character(*), optional, intent(in) :: key
        type(ut_cell), allocatable :: larger(:)
        if (present(key)) then
            slot = ut_find(handle, key)
            if (slot /= 0) return
        end if
        slot = size(ut_rows(handle)%entries) + 1
        allocate(larger(slot))
        larger(:slot-1) = ut_rows(handle)%entries
        if (present(key)) larger(slot)%key = key
        call move_alloc(larger, ut_rows(handle)%entries)
    end function

    function ut_take(handle, last, remove) result(value)
        integer(8), intent(in) :: handle
        logical, intent(in) :: last, remove
        type(ut_cell) :: value
        type(ut_cell), allocatable :: smaller(:)
        integer :: n
        n = size(ut_rows(handle)%entries)
        if (n == 0) error stop "empty collection"
        value = ut_rows(handle)%entries(merge(n, 1, last))
        if (remove) then
            allocate(smaller(n-1))
            if (last) then
                smaller = ut_rows(handle)%entries(:n-1)
            else
                smaller = ut_rows(handle)%entries(2:)
            end if
            call move_alloc(smaller, ut_rows(handle)%entries)
        end if
    end function

    subroutine ut_object_discard(value)
        integer(8), intent(in) :: value
        associate(ignored => value)
        end associate
    end subroutine

    subroutine map_set(handle, key, value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        integer(8), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle, key)
        ut_rows(handle)%entries(slot)%number = value
    end subroutine

    subroutine stack_push(handle, value)
        integer(8), intent(in) :: handle
        integer(8), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle)
        ut_rows(handle)%entries(slot)%number = value
    end subroutine

    subroutine queue_enqueue(handle, value)
        integer(8), intent(in) :: handle
        integer(8), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle)
        ut_rows(handle)%entries(slot)%number = value
    end subroutine

    function map_get(handle, key) result(value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        integer(8) :: value
        integer :: slot
        slot = ut_find(handle, key)
        if (slot == 0) error stop "missing map key"
        value = ut_rows(handle)%entries(slot)%number
    end function

    function stack_peek(handle) result(value)
        integer(8), intent(in) :: handle
        integer(8) :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .true., .false.)
        value = cell%number
    end function

    function stack_pop(handle) result(value)
        integer(8), intent(in) :: handle
        integer(8) :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .true., .true.)
        value = cell%number
    end function

    function queue_peek(handle) result(value)
        integer(8), intent(in) :: handle
        integer(8) :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .false., .false.)
        value = cell%number
    end function

    function queue_dequeue(handle) result(value)
        integer(8), intent(in) :: handle
        integer(8) :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .false., .true.)
        value = cell%number
    end function

    subroutine map_set_text(handle, key, value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        character(*), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle, key)
        ut_rows(handle)%entries(slot)%text = value
    end subroutine

    subroutine stack_push_text(handle, value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle)
        ut_rows(handle)%entries(slot)%text = value
    end subroutine

    subroutine queue_enqueue_text(handle, value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle)
        ut_rows(handle)%entries(slot)%text = value
    end subroutine

    function map_get_text(handle, key) result(value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        character(:), allocatable :: value
        integer :: slot
        slot = ut_find(handle, key)
        if (slot == 0) error stop "missing map key"
        value = ut_rows(handle)%entries(slot)%text
    end function

    function stack_peek_text(handle) result(value)
        integer(8), intent(in) :: handle
        character(:), allocatable :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .true., .false.)
        value = cell%text
    end function

    function stack_pop_text(handle) result(value)
        integer(8), intent(in) :: handle
        character(:), allocatable :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .true., .true.)
        value = cell%text
    end function

    function queue_peek_text(handle) result(value)
        integer(8), intent(in) :: handle
        character(:), allocatable :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .false., .false.)
        value = cell%text
    end function

    function queue_dequeue_text(handle) result(value)
        integer(8), intent(in) :: handle
        character(:), allocatable :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .false., .true.)
        value = cell%text
    end function

    subroutine map_set_boolean(handle, key, value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        logical, intent(in) :: value
        integer :: slot
        slot = ut_slot(handle, key)
        ut_rows(handle)%entries(slot)%flag = value
    end subroutine

    subroutine stack_push_boolean(handle, value)
        integer(8), intent(in) :: handle
        logical, intent(in) :: value
        integer :: slot
        slot = ut_slot(handle)
        ut_rows(handle)%entries(slot)%flag = value
    end subroutine

    subroutine queue_enqueue_boolean(handle, value)
        integer(8), intent(in) :: handle
        logical, intent(in) :: value
        integer :: slot
        slot = ut_slot(handle)
        ut_rows(handle)%entries(slot)%flag = value
    end subroutine

    function map_get_boolean(handle, key) result(value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        logical :: value
        integer :: slot
        slot = ut_find(handle, key)
        if (slot == 0) error stop "missing map key"
        value = ut_rows(handle)%entries(slot)%flag
    end function

    function stack_peek_boolean(handle) result(value)
        integer(8), intent(in) :: handle
        logical :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .true., .false.)
        value = cell%flag
    end function

    function stack_pop_boolean(handle) result(value)
        integer(8), intent(in) :: handle
        logical :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .true., .true.)
        value = cell%flag
    end function

    function queue_peek_boolean(handle) result(value)
        integer(8), intent(in) :: handle
        logical :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .false., .false.)
        value = cell%flag
    end function

    function queue_dequeue_boolean(handle) result(value)
        integer(8), intent(in) :: handle
        logical :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .false., .true.)
        value = cell%flag
    end function

    subroutine map_set_real(handle, key, value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        real(8), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle, key)
        ut_rows(handle)%entries(slot)%fraction = value
    end subroutine

    subroutine stack_push_real(handle, value)
        integer(8), intent(in) :: handle
        real(8), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle)
        ut_rows(handle)%entries(slot)%fraction = value
    end subroutine

    subroutine queue_enqueue_real(handle, value)
        integer(8), intent(in) :: handle
        real(8), intent(in) :: value
        integer :: slot
        slot = ut_slot(handle)
        ut_rows(handle)%entries(slot)%fraction = value
    end subroutine

    function map_get_real(handle, key) result(value)
        integer(8), intent(in) :: handle
        character(*), intent(in) :: key
        real(8) :: value
        integer :: slot
        slot = ut_find(handle, key)
        if (slot == 0) error stop "missing map key"
        value = ut_rows(handle)%entries(slot)%fraction
    end function

    function stack_peek_real(handle) result(value)
        integer(8), intent(in) :: handle
        real(8) :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .true., .false.)
        value = cell%fraction
    end function

    function stack_pop_real(handle) result(value)
        integer(8), intent(in) :: handle
        real(8) :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .true., .true.)
        value = cell%fraction
    end function

    function queue_peek_real(handle) result(value)
        integer(8), intent(in) :: handle
        real(8) :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .false., .false.)
        value = cell%fraction
    end function

    function queue_dequeue_real(handle) result(value)
        integer(8), intent(in) :: handle
        real(8) :: value
        type(ut_cell) :: cell
        cell = ut_take(handle, .false., .true.)
        value = cell%fraction
    end function
end module common_library
