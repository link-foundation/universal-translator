% Greatest element of a list in MATLAB/Octave

1;

numbers = [17, 4, 93, 28, 65, 3, 80];
greatest = numbers(1);
for number = builtin('reshape', numbers, 1, [])
    if number > greatest
        greatest = number;
    end
end
fprintf('The greatest element is %d\n', greatest);
