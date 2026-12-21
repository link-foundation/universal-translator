program progression
  implicit none
  integer :: term, multiple

  do term = -4, 7, 3
    print '(i0)', term
  end do
  do multiple = 0, 10, 5
    print '(i0)', multiple
  end do
end program progression
