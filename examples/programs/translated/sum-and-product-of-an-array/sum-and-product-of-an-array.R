# Sum and product of an array in R

numbers <- c(1L, 2L, 3L, 4L, 5L)
total <- 0L
product <- 1L
for (index in (function(lo, hi) if (lo < hi) lo:(hi - 1L) else base::integer())(0L, length(numbers))) {
    total <- total + numbers[index + 1L]
    product <- product * numbers[index + 1L]
}
cat("Sum: ", total, "\n", sep = "")
cat("Product: ", product, "\n", sep = "")
