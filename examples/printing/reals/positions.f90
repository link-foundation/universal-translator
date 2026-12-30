program main
    implicit none
    real(8) :: whole
    real(8) :: ratio
    integer(8) :: count_

    whole = -40.0d0
    ratio = 98.6d0
    count_ = 3
    print '(*(g0))', real_text(ratio)
    print '(*(g0))', real_text(half(7.5d0))
    print '(*(g0))', 'ratio ', real_text(ratio), ' of ', count_
    print '(*(g0))', 'whole ', real_text(whole)
    print '(*(g0))', real_text(ratio), ' ', count_
    write (*, '(*(g0))', advance='no') real_text(ratio)
    write (*, '(*(g0))', advance='no') ' and '
    print '(*(g0))', real_text(half(ratio))
    do while (ratio > 10.0d0)
        ratio = half(ratio)
        print '(*(g0))', 'halved to ', real_text(ratio)
    end do
    if (ratio < whole) then
        print '(*(g0))', real_text(whole)
    else
        print '(*(g0))', real_text(ratio - whole)
    end if

contains

    ! A real in every place where a program prints one.
    recursive real(8) function half(value_) result(half_result)
        real(8), value :: value_

        half_result = value_ / 2.0d0
        return
    end function half

    ! The shortest text that reads back as the same real.
    recursive function real_text(number) result(text)
        real(8), value :: number
        character(len=:), allocatable :: text
        character(len=40) :: written
        character(len=20) :: digits
        real(8) :: magnitude, back
        integer(8) :: mantissa, candidate
        integer :: precision, exponent, mark, length, point, status
        intrinsic :: abs, adjustl, huge, index, len_trim, merge, repeat, sign, trim

        magnitude = abs(number)
        if (number /= number) then
            text = 'NaN'
            return
        else if (magnitude > huge(magnitude)) then
            text = 'Infinity'
        else if (magnitude == 0) then
            text = '0'
        else
            search: do precision = 1, 17
                write (digits, '(a, i0, a)') '(es40.', precision - 1, 'e3)'
                write (written, digits) magnitude
                mark = index(written, 'E')
                read (written(mark + 1:), *) exponent
                digits = adjustl(written(:mark - 1))
                digits = digits(1:1) // digits(3:)
                read (digits, *) mantissa
                exponent = exponent - precision + 1
                do candidate = mantissa, mantissa + 1
                    write (written, '(i0, a, i0)') candidate, 'e', exponent
                    read (written, *, iostat=status) back
                    if (status == 0 .and. back == magnitude) exit search
                end do
            end do search
            write (digits, '(i0)') candidate
            length = len_trim(digits)
            point = length + exponent
            do while (length > 1 .and. digits(length:length) == '0')
                length = length - 1
            end do
            if (length <= point .and. point <= 21) then
                text = digits(:length) // repeat('0', point - length)
            else if (0 < point .and. point <= 21) then
                text = digits(:point) // '.' // digits(point + 1:length)
            else if (-6 < point .and. point <= 0) then
                text = '0.' // repeat('0', -point) // digits(:length)
            else
                write (written, '(i0)') abs(point - 1)
                text = digits(:1)
                if (length > 1) text = text // '.' // digits(2:length)
                text = text // merge('e-', 'e+', point < 1) // trim(written)
            end if
        end if
        if (sign(1d0, number) < 0) text = '-' // text
    end function real_text
end program main
