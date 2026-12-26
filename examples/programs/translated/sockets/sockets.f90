program main
    use common_library
    implicit none
    integer(8) :: listener
    integer(8) :: port
    integer(8) :: client
    integer(8) :: server

    listener = open_listener()
    port = tcp_local_port(listener)
    client = tcp_connect('127.0.0.1', port)
    server = tcp_accept(listener)
    call tcp_send(client, 'hé')
    print '(*(g0))', receive_request(server)
    call tcp_send(server, 'okay')
    print '(*(g0))', tcp_receive(client, 4)
    call disconnect(server)
    call tcp_close(client)
    call tcp_close(listener)

contains

    recursive integer(8) function open_listener() result(open_listener_result)
        open_listener_result = tcp_listen('127.0.0.1', 0)
        return
    end function open_listener

    recursive function receive_message(stream, byte_count) result(receive_message_result)
        integer(8), value :: stream
        integer(8), value :: byte_count
        character(len=:), allocatable :: receive_message_result

        receive_message_result = tcp_receive(stream, byte_count)
        return
    end function receive_message

    recursive function receive_request(stream) result(receive_request_result)
        integer(8), value :: stream
        character(len=:), allocatable :: receive_request_result

        receive_request_result = receive_message(stream, 3_8)
        return
    end function receive_request

    recursive subroutine disconnect(stream)
        integer(8), value :: stream

        call tcp_close(stream)
    end subroutine disconnect
end program main
