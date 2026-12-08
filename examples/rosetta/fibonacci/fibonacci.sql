WITH RECURSIVE requests(ordinal, remaining, earlier, later) AS (
  VALUES (0, 0, 0, 1), (1, 1, 0, 1), (2, 2, 0, 1), (3, 7, 0, 1),
    (4, 12, 0, 1), (5, 20, 0, 1), (6, 40, 0, 1)
), pairs(ordinal, remaining, earlier, later) AS (
  SELECT ordinal, remaining, earlier, later FROM requests
  UNION ALL
  SELECT ordinal, remaining - 1, later, earlier + later
  FROM pairs WHERE remaining > 0
)
SELECT earlier FROM pairs WHERE remaining <= 0 ORDER BY ordinal;
