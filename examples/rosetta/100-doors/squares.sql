WITH RECURSIVE initial(ordinal, root) AS (
  VALUES (0, 1)
), roots(ordinal, root) AS (
  SELECT ordinal, root FROM initial
  UNION ALL
  SELECT ordinal + 1, root + 1 FROM roots WHERE root <= 10
)
SELECT root * root FROM roots WHERE root <= 10 ORDER BY ordinal;
