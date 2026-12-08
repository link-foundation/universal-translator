local function advance(count, earlier, later)
    if count == 0 then
        return earlier
    end
    return advance(count - 1, later, earlier + later)
end

local function fibonacci(index)
    return advance(index, 0, 1)
end

print(fibonacci(0))
print(fibonacci(1))
print(fibonacci(2))
print(fibonacci(7))
print(fibonacci(12))
print(fibonacci(20))
print(fibonacci(40))
