WITH RECURSIVE widths(width) AS (
  SELECT 1 WHERE 1 < 6
  UNION ALL
  SELECT width + 1 FROM widths WHERE width + 1 < 6
), lines(width, position, row_text) AS (
  SELECT width, 0, '' FROM widths
  UNION ALL
  SELECT width, position + 1, row_text || '*' FROM lines WHERE position < width
)
SELECT row_text FROM lines WHERE position >= width ORDER BY width ASC;
