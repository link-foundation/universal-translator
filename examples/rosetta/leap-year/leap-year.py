def classification(year: int) -> str:
    if year % 100 == 0:
        if year % 400 == 0:
            return "leap"
        return "common"
    if year % 4 == 0:
        return "leap"
    return "common"


print(classification(1582))
print(classification(1600))
print(classification(1700))
print(classification(1900))
print(classification(1996))
print(classification(1999))
print(classification(2000))
print(classification(2004))
print(classification(2024))
print(classification(2100))
print(classification(2400))
