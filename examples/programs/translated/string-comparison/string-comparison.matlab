% Compare texts in Unicode scalar order

1;

% Universal Translator Unicode scalar operation: ut_scalar_compare
function result = ut_scalar_compare(left, right)
    a = unicode2native(left, 'UTF-8');
    b = unicode2native(right, 'UTF-8');
    for k = 1:min(numel(a), numel(b))
        if a(k) ~= b(k)
            result = sign(double(a(k)) - double(b(k)));
            return;
        end
    end
    result = sign(numel(a) - numel(b));
end


fprintf('%d\n', ut_scalar_compare('😀', ''));
fprintf('%d\n', ut_scalar_compare('cat', 'catalog'));
fprintf('%d\n', ut_scalar_compare('café', 'café'));
fprintf('%d\n', ut_scalar_compare('é', 'é'));
