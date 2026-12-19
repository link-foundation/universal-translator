% Loops/Foreach in MATLAB/Octave: print every element of a collection

1;

numbers = [1, 1, 2, 3, 5, 8, 13, 21];
for number = builtin('reshape', numbers, 1, [])
    fprintf('%d\n', number);
end
