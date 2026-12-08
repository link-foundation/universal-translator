program main
  implicit none
  integer :: door, pass
  logical :: is_open

  do door = 1, 100
    is_open = .false.
    do pass = 1, door
      if (mod(door, pass) == 0) is_open = .not. is_open
    end do
    if (is_open) print '(i0)', door
  end do
end program main
