WITH RECURSIVE numbers(term) AS (
  SELECT 1 WHERE 1 < 11
  UNION ALL
  SELECT term + 1 FROM numbers WHERE term + 1 < 11
), output(term, content) AS (
  SELECT term, group_concat(term, ', ') OVER (
    PARTITION BY (term + 4) / 5 ORDER BY term
  )
  FROM numbers
)
SELECT content FROM output WHERE term % 5 = 0 ORDER BY term;
