WITH RECURSIVE numbers(value) AS (
    SELECT 1 WHERE 1 < 101
    UNION ALL
    SELECT value + 1 FROM numbers WHERE value + 1 < 101
)
SELECT CASE WHEN value % 5 = 0 THEN
         CASE WHEN value % 3 = 0 THEN 'FizzBuzz' ELSE 'Buzz' END
       WHEN value % 3 = 0 THEN 'Fizz'
       ELSE value END
FROM numbers
ORDER BY value ASC;
