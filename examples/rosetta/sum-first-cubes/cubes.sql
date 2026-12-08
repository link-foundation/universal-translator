WITH RECURSIVE
  first_row(visit, term, triangle) AS (VALUES (0, 0, 0)),
  triangular_numbers(visit, term, triangle) AS (
    SELECT visit, term, triangle FROM first_row
    UNION ALL
    SELECT visit + 1,
           term + 1,
           triangle + term + 1
    FROM triangular_numbers
    WHERE term < 50
  )
SELECT triangle * triangle
FROM triangular_numbers
WHERE term < 50
ORDER BY visit;
