1;

% Real array values retain their fractional part when stored and read.
measurements = [1.0, 2.5];
measurements(1) = measurements(1) + 2.75;
measurements(2) = measurements(2) - 43;
fprintf('%d\n', numel(measurements));
fprintf('%g\n', measurements(1));
fprintf('%g\n', measurements(2));
