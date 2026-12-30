program main
    use common_library
    implicit none
    integer(8) :: colors

    colors = map_create()
    call map_set(colors, 'blue', 2_8)
    call map_set(colors, 'red', 1_8)
    call map_set(colors, 'blue', 3_8)
    print '(*(g0))', map_size(colors)
    print '(*(g0))', map_get(colors, 'blue')
end program main
