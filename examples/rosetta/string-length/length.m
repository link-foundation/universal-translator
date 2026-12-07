1;

function report(sample)
    fprintf('%d\n', sum(bitand(unicode2native(sample, 'UTF-8'), 192) ~= 128));
    fprintf('%d\n', numel(unicode2native(sample, 'UTF-8')));
end

report('møøse');
report('𝔘𝔫𝔦𝔠𝔬𝔡𝔢');
report('J̲o̲s̲é̲');
report('');
