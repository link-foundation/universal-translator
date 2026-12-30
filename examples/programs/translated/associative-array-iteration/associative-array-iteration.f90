program main
    use common_library
    implicit none
    integer(8) :: colors
    type(ut_key), allocatable, dimension(:) :: keys
    integer(8) :: index
    character(len=:), allocatable :: key

    colors = map_create()
    call map_set(colors, 'red', 3_8)
    call map_set(colors, 'blue', 2_8)
    call map_set(colors, 'amber', 1_8)
    keys = map_keys(colors)
    do index = 0, size(keys, kind=8) - 1
        key = ut_map_key_text(keys(index + 1))
        print '(*(g0))', key, ' ', map_get(colors, key)
    end do
end program main
