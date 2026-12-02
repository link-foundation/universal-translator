function apply_to_each(callback)
    values = [1, 2, 3]
    for value in values
        println(callback(value))
    end
end

function main()
    apply_to_each((value) -> value * 3)
end

main()
