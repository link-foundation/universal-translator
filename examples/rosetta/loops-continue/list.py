for value in range(1, 11):
    if value % 5 == 0:
        print(value)
        continue
    print(value, end=', ')
