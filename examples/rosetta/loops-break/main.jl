# Universal Translator bounded random operation: ut_random_below2
const ut_random_below2_source = rand
function ut_random_below2(limit)
    return ut_random_below2_source(0:(limit - 1))
end

while true
    candidate = ut_random_below2(20)
    println(candidate)
    if candidate == 10
        break
    end
    println(ut_random_below2(20))
end
