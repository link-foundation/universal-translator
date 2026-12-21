for i = 1:10
    fprintf('%d', i);
    if rem(i, 5) == 0
        fprintf('\n');
        continue;
    end
    fprintf(', ');
end
