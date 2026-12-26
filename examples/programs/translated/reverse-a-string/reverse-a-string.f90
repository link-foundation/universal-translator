! Reverse the scalar values in a text

program main
    use common_library
    implicit none
    character(len=:), allocatable :: input
    character(len=:), allocatable :: reversed
    type(ut_key), allocatable, dimension(:) :: characters
    integer(8) :: index
    character(len=:), allocatable :: scalar

    input = 'a😀é'
    reversed = ''
    characters = ut_scalar_characters(input)
    do index = 0, size(characters, kind=8) - 1
        scalar = ut_map_key_text(characters(index + 1))
        reversed = (scalar // reversed)
    end do
    print '(*(g0))', reversed

contains

    ! Universal Translator Unicode scalar operation: ut_scalar_characters
    function ut_scalar_characters(text) result(items)
        character(len=*), intent(in) :: text
        type(ut_key), allocatable :: items(:)
        integer(8) :: n, i, count, octet, start
        n = len(text, kind=8)
        count = 0
        do i = 1, n
            octet = iachar(text(i:i), kind=8)
            if (octet < 128 .or. octet >= 192) count = count + 1
        end do
        allocate(items(count))
        count = 0
        start = 1
        do i = 1, n
            octet = iachar(text(i:i), kind=8)
            if (octet >= 128 .and. octet < 192) cycle
            if (count > 0) items(count)%text = text(start:i-1)
            start = i
            count = count + 1
        end do
        if (count > 0) items(count)%text = text(start:n)
    end function ut_scalar_characters
end program main
