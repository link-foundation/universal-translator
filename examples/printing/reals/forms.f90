program main
    implicit none
    real(8) :: tiny
    integer(8) :: step

    print '(*(g0))', real_text(3.75d0)
    print '(*(g0))', real_text(-40.0d0)
    print '(*(g0))', real_text(98.6d0)
    print '(*(g0))', real_text(100.0d0)
    print '(*(g0))', real_text(0.0d0)
    print '(*(g0))', real_text(-0.0d0)
    print '(*(g0))', real_text(added(0.1d0, 0.2d0))
    print '(*(g0))', real_text(divided(1.0d0, 3.0d0))
    print '(*(g0))', real_text(divided(2.0d0, 3.0d0))
    print '(*(g0))', real_text(multiplied(4.35d0, 100.0d0))
    print '(*(g0))', real_text(9007199254740992.0d0)
    print '(*(g0))', real_text(123456789012345680000.0d0)
    print '(*(g0))', real_text(1d+21)
    print '(*(g0))', real_text(-2.5d+25)
    print '(*(g0))', real_text(1.7976931348623157d+308)
    print '(*(g0))', real_text(0.000001d0)
    print '(*(g0))', real_text(0.00000123d0)
    print '(*(g0))', real_text(1d-7)
    print '(*(g0))', real_text(-1.5d-7)
    print '(*(g0))', real_text(2.2250738585072014d-308)

    ! The smallest real above zero, halved down to it.
    tiny = 1.0d0
    do step = 0, 1073
        tiny = tiny / 2.0d0
    end do
    print '(*(g0))', real_text(tiny)
    print '(*(g0))', real_text(tiny * 3.0d0)

contains

    ! The forms the text of a real takes: the fewest digits that read back as
    ! the same real, without a point when it is whole and with an exponent when
    ! it is very large or very small.
    recursive real(8) function added(left, right) result(added_result)
        real(8), value :: left
        real(8), value :: right

        added_result = left + right
        return
    end function added

    recursive real(8) function multiplied(left, right) result(multiplied_result)
        real(8), value :: left
        real(8), value :: right

        multiplied_result = left * right
        return
    end function multiplied

    recursive real(8) function divided(left, right) result(divided_result)
        real(8), value :: left
        real(8), value :: right

        divided_result = left / right
        return
    end function divided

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
