class Counter:
    def __init__(self, value):
        self.value = value
    def increase(self, amount):
        self.value = self.value + amount
    def read(self):
        return self.value

first = Counter(3)
second = Counter(7)
first.increase(2)
print(first.read())
print(second.read())
