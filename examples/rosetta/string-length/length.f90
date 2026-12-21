program string_length
    implicit none
    call report('møøse')
    call report('𝔘𝔫𝔦𝔠𝔬𝔡𝔢')
    call report('J̲o̲s̲é̲')
    call report('')
contains
    subroutine report(sample)
        character(len=*), intent(in) :: sample
        intrinsic :: len

        print '(i0)', scalar_count(sample)
        print '(i0)', len(sample)
    end subroutine

    integer function scalar_count(sample) result(total)
        character(len=*), intent(in) :: sample
        integer :: position, octet, scalars
        intrinsic :: len, iachar

        scalars = 0
        do position = 1, len(sample)
            octet = iachar(sample(position:position))
            if (octet < 128 .or. octet >= 192) then
                scalars = scalars + 1
            end if
        end do
        total = scalars
    end function
end program
