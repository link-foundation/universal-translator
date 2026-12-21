# Bubble sort in R: sort a list of numbers

numbers <- c(5L, 3L, 8L, 1L, 9L, 2L, 7L)
count <- length(numbers)
for (pass in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(0L, count - 1L)) {
    for (index in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(0L, count - 1L - pass)) {
        if (numbers[index + 1L] > numbers[index + 2L]) {
            swap <- numbers[index + 1L]
            numbers[index + 1L] <- numbers[index + 2L]
            numbers[index + 2L] <- swap
        }
    }
}
for (position in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(0L, count)) {
    cat(numbers[position + 1L], "\n", sep = "")
}
