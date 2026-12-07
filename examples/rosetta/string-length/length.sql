-- SQLite counts UTF-8 scalar values in text and produces two hex digits per byte.
SELECT length('møøse');
SELECT length(hex('møøse')) / 2;
SELECT length('𝔘𝔫𝔦𝔠𝔬𝔡𝔢');
SELECT length(hex('𝔘𝔫𝔦𝔠𝔬𝔡𝔢')) / 2;
SELECT length('J̲o̲s̲é̲');
SELECT length(hex('J̲o̲s̲é̲')) / 2;
SELECT length('');
SELECT length(hex('')) / 2;
