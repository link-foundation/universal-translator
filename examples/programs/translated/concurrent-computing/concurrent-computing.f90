program main
    use common_library
    implicit none
    integer(8) :: first
    integer(8) :: second

    first = start_count()
    second = thread_start(double)
    print '(*(g0))', collect(first)
    print '(*(g0))', thread_join(second)

contains

    recursive integer(8) function count_() result(count__result)
        count__result = 6 * 7
        return
    end function count_

    recursive integer(8) function double() result(double_result)
        double_result = 2 * 11
        return
    end function double

    recursive integer(8) function start_count() result(start_count_result)
        start_count_result = thread_start(count_)
        return
    end function start_count

    recursive integer(8) function collect(worker) result(collect_result)
        integer(8), value :: worker

        collect_result = thread_join(worker)
        return
    end function collect
end program main
