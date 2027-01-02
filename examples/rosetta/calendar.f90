PROGRAM LINE_PRINTER
    IMPLICIT NONE
    CALL CALENDAR(1969)
CONTAINS
    SUBROUTINE CALENDAR(YEAR)
        INTEGER, INTENT(IN) :: YEAR
        INTEGER :: PREV, FIRST, MONTH, WEEKDAY, DAY, COLUMN, WEEK, LENGTHS(12)
        CHARACTER(132) :: ROWS(8)
        LENGTHS = [31,28,31,30,31,30,31,31,30,31,30,31]
        IF (MOD(YEAR,4) == 0 .AND. (MOD(YEAR,100) /= 0 .OR. MOD(YEAR,400) == 0)) LENGTHS(2) = 29
        PREV = YEAR - 1
        WEEKDAY = MOD(YEAR + PREV/4 - PREV/100 + PREV/400, 7)
        PRINT '(A)', '[ART]'
        DO FIRST = 1, 12, 6
            ROWS = ' '
            DO MONTH = FIRST, FIRST+5
                COLUMN = 2 + 22*(MONTH-FIRST)
                WRITE(ROWS(1)(COLUMN+6:COLUMN+12), '(I2.2,A,I4.4)') MONTH, '/', YEAR
                ROWS(2)(COLUMN:COLUMN+19) = 'SU MO TU WE TH FR SA'
                WEEK = 3
                DO DAY = 1, LENGTHS(MONTH)
                    WRITE(ROWS(WEEK)(COLUMN+3*WEEKDAY:COLUMN+3*WEEKDAY+1), '(I2)') DAY
                    WEEKDAY = MOD(WEEKDAY+1,7)
                    IF (WEEKDAY == 0) WEEK = WEEK+1
                END DO
            END DO
            PRINT '(A)', ROWS
            PRINT '(A)', ''
        END DO
    END SUBROUTINE
END PROGRAM
