WITH RECURSIVE
  start_input(visit, amount) AS (VALUES (0, 1024)),
  halves(visit, amount) AS (
    SELECT visit, amount FROM start_input
    UNION ALL
    SELECT visit + 1, amount / 2 FROM halves WHERE 1 <= amount
  )
SELECT amount FROM halves WHERE 1 <= amount ORDER BY visit ASC;
