! Copy names owned by the C runtime into length-preserving Fortran strings.
submodule (common_library) filesystem_bindings
    use iso_c_binding, only: c_char, c_int, c_long_long, c_null_char, c_ptr, c_size_t, c_f_pointer
    implicit none
    interface
        function string_length(ptr) bind(c, name="strlen") result(n)
            import c_size_t, c_ptr
            type(c_ptr), value :: ptr
            integer(c_size_t) :: n
        end function
        function c_is_file(path) bind(c, name="ut_fortran_is_file") result(res)
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
            integer(c_int) :: res
        end function
        function c_is_directory(path) bind(c, name="ut_fortran_is_directory") result(res)
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
            integer(c_int) :: res
        end function
        function c_is_symlink(path) bind(c, name="ut_fortran_is_symlink") result(res)
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
            integer(c_int) :: res
        end function
        subroutine c_make_directory(path) bind(c, name="ut_fortran_make_directory")
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
        end subroutine
        subroutine c_remove_file(path) bind(c, name="ut_fortran_remove_file")
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
        end subroutine
        subroutine c_remove_directory(path) bind(c, name="ut_fortran_remove_directory")
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
        end subroutine
        subroutine c_rename_path(path, destination) bind(c, name="ut_fortran_rename_path")
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*), destination(*)
        end subroutine
        function c_try_truncate_file(path, length) bind(c, name="ut_fortran_try_truncate_file") result(res)
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
            integer(c_long_long), value :: length
            integer(c_int) :: res
        end function
        function c_file_size(path) bind(c, name="ut_fortran_file_size") result(res)
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
            integer(c_long_long) :: res
        end function
        function c_real_path(path) bind(c, name="ut_fortran_real_path") result(res)
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
            type(c_ptr) :: res
        end function
        function c_list_directory(path, count) bind(c, name="ut_fortran_list_directory") result(res)
            import c_char, c_int, c_long_long, c_ptr
            character(kind=c_char), intent(in) :: path(*)
            integer(c_int), intent(out) :: count
            type(c_ptr) :: res
        end function
    end interface
contains
    function c_path(path) result(bytes)
        character(*), intent(in) :: path
        character(:), allocatable :: bytes
        if (index(path, c_null_char) /= 0) error stop 'embedded NUL in path'
        bytes = path // c_null_char
    end function

    function copy_name(ptr) result(text)
        type(c_ptr), intent(in) :: ptr
        character(kind=c_char), pointer :: bytes(:)
        character(:), allocatable :: text
        integer(c_size_t) :: n, i
        n = string_length(ptr)
        call c_f_pointer(ptr, bytes, [n])
        allocate(character(n) :: text)
        do i = 1, n
            text(i:i) = bytes(i)
        end do
    end function

    module procedure is_file
        is_file = c_is_file(c_path(path)) /= 0
    end procedure
    module procedure is_directory
        is_directory = c_is_directory(c_path(path)) /= 0
    end procedure
    module procedure is_symlink
        is_symlink = c_is_symlink(c_path(path)) /= 0
    end procedure
    module procedure make_directory
        call c_make_directory(c_path(path))
    end procedure
    module procedure remove_file
        call c_remove_file(c_path(path))
    end procedure
    module procedure remove_directory
        call c_remove_directory(c_path(path))
    end procedure
    module procedure rename_path
        call c_rename_path(c_path(path), c_path(destination))
    end procedure
    module procedure try_truncate_file
        try_truncate_file = c_try_truncate_file(c_path(path), length) /= 0
    end procedure
    module procedure file_size
        file_size = c_file_size(c_path(path))
    end procedure
    module procedure real_path
        text = copy_name(c_real_path(c_path(path)))
    end procedure
    module procedure list_directory
        type(c_ptr) :: ptr
        type(c_ptr), pointer :: names(:)
        integer(c_int) :: n, i
        ptr = c_list_directory(c_path(path), n)
        call c_f_pointer(ptr, names, [n])
        allocate(items(n))
        do i = 1, n
            items(i)%text = copy_name(names(i))
        end do
    end procedure
end submodule
