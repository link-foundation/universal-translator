! Towers of Hanoi in Fortran, solved recursively

program main
    implicit none

    call move_disks(4_8, 1_8, 3_8, 2_8)

contains

    recursive subroutine move_disks(count_, source, target, spare)
        integer(8), value :: count_
        integer(8), value :: source
        integer(8), value :: target
        integer(8), value :: spare

        if (count_ == 0) then
            return
        end if
        call move_disks(count_ - 1_8, source, spare, target)
        print '(*(g0))', 'Move disk ', count_, ' from ', source, ' to ', target
        call move_disks(count_ - 1_8, spare, target, source)
    end subroutine move_disks
end program main
