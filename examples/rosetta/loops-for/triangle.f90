program triangle
  implicit none
  integer :: length, position
  do length = 1, 5
    do position = 1, length
      write (*, '(a)', advance='no') '*'
    end do
    write (*, '(a)') ''
  end do
end program triangle
