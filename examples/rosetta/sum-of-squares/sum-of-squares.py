def squared_norm(vector):
    result = 0.0
    for coordinate in vector:
        result = result + coordinate * coordinate
    return result


print(squared_norm([]))
print(squared_norm([-2.5]))
print(squared_norm([-3, 4, -12]))
print(squared_norm([1.5, -2.25, 4.0]))
print(squared_norm([-0.5, 0, 3, 2.75, -1.0, 0.125]))
