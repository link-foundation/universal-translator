submodule (common_library) system_bindings
    use iso_c_binding, only: c_int, c_char, c_int64_t, c_null_char, c_funptr, c_funloc
    implicit none
    interface
        function start(callback) bind(c, name="ut_fortran_start") result(handle)
            import c_funptr, c_int64_t
            type(c_funptr), value :: callback
            integer(c_int64_t) :: handle
        end function
        function join(handle) bind(c, name="ut_fortran_join") result(value)
            import c_int64_t
            integer(c_int64_t), value :: handle
            integer(c_int64_t) :: value
        end function
        function open_socket(host, port, listening) bind(c, name="ut_fortran_open") result(fd)
            import c_char, c_int64_t, c_int
            character(kind=c_char) :: host(*)
            integer(c_int64_t), value :: port
            integer(c_int), value :: listening
            integer(c_int64_t) :: fd
        end function
        function port_of(fd) bind(c, name="ut_fortran_port") result(port)
            import c_int64_t
            integer(c_int64_t), value :: fd
            integer(c_int64_t) :: port
        end function
        function accept_socket(listener) bind(c, name="ut_fortran_accept") result(fd)
            import c_int64_t
            integer(c_int64_t), value :: listener
            integer(c_int64_t) :: fd
        end function
        subroutine transmit(fd, bytes, count, receive) bind(c, name="ut_fortran_transfer")
            import c_int64_t, c_int, c_char
            integer(c_int64_t), value :: fd, count
            character(kind=c_char) :: bytes(*)
            integer(c_int), value :: receive
        end subroutine
        subroutine close_socket(fd) bind(c, name="ut_fortran_close")
            import c_int64_t
            integer(c_int64_t), value :: fd
        end subroutine
    end interface
contains
    ! A literal has the default kind, while a translated variable has kind 8.
    integer(8) function as_integer(n)
        class(*), intent(in) :: n
        select type(n)
        type is (integer)
            as_integer = n
        type is (integer(8))
            as_integer = n
        class default
            error stop 'expected integer'
        end select
    end function

    module procedure thread_start
        thread_start = start(c_funloc(work))
    end procedure
    module procedure thread_join
        thread_join = join(handle)
    end procedure
    module procedure tcp_listen
        tcp_listen = open_socket(host // c_null_char, as_integer(port), 1)
    end procedure
    module procedure tcp_connect
        tcp_connect = open_socket(host // c_null_char, as_integer(port), 0)
    end procedure
    module procedure tcp_local_port
        tcp_local_port = port_of(listener)
    end procedure
    module procedure tcp_accept
        tcp_accept = accept_socket(listener)
    end procedure
    module procedure tcp_send
        call transmit(stream, text, len(text, kind=8), 0)
    end procedure
    module procedure tcp_receive
        integer(8) :: size
        size = as_integer(count)
        if (size < 0) error stop 'negative byte count'
        allocate(character(size) :: text)
        call transmit(stream, text, size, 1)
    end procedure
    module procedure tcp_close
        call close_socket(socket)
    end procedure
end submodule
