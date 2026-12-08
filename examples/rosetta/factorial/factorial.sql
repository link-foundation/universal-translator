WITH RECURSIVE arguments(ordinal, remaining, product) AS (
  VALUES (0, 0, 1), (1, 1, 1), (2, 5, 1), (3, 10, 1)
), countdown(ordinal, remaining, product) AS (
  SELECT ordinal, remaining, product FROM arguments
  UNION ALL
  SELECT ordinal, remaining - 1, product * remaining
  FROM countdown WHERE remaining > 1
)
SELECT product FROM countdown WHERE remaining <= 1 ORDER BY ordinal;
