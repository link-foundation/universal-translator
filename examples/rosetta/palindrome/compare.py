from common_library import read_line


def palindrome(text: str) -> str:
    front = 0
    back = len(text) - 1
    while front < back:
        if text[front] != text[back]:
            return "no"
        front += 1
        back -= 1
    return "yes"


print(palindrome(read_line()))
