1;

% Writes a real using the shortest round-tripping decimal.
function output = ut_real_text(value)
    sign_text = '';
    if value < 0 || (value == 0 && 1 / value < 0)
        sign_text = '-';
    end
    if builtin('isnan', value)
        output = 'NaN';
        return;
    elseif builtin('isinf', value)
        output = [sign_text, 'Infinity'];
        return;
    elseif value == 0
        output = [sign_text, '0'];
        return;
    end
    magnitude = builtin('abs', value);
    zero = '0';
    nine = '9';

    for precision = 0:16
        candidate = builtin('sprintf', '%.*e', precision, magnitude);
        exponent_at = builtin('find', candidate == 'e', 1);
        digits = candidate(1:exponent_at - 1);
        digits(digits == '.') = [];
        scale = builtin('sscanf', candidate(exponent_at + 1:end), '%d', 1) - precision;
        % Try the nearest decimal before its neighbors, which may be inside
        % unequal binary64 rounding boundaries when the nearest is outside.
        matched = false;
        for step = [0, -1, 1]
            adjusted = digits;
            adjusted_scale = scale;
            if step == -1 && digits(1) == '1' && builtin('all', digits(2:end) == '0')
                adjusted = nine(builtin('ones', 1, builtin('numel', digits)));
                adjusted_scale = scale - 1;
            elseif step ~= 0
                % Both chunks fit exactly in a double even at 17 digits.
                split = builtin('max', 0, builtin('numel', digits) - 8);
                high = 0;
                if split > 0
                    high = builtin('sscanf', digits(1:split), '%d', 1);
                end
                low = builtin('sscanf', digits(split + 1:end), '%d', 1) + step;
                carry = builtin('floor', low / 100000000);
                high = high + carry;
                low = low - carry * 100000000;
                if high == 0
                    adjusted = builtin('sprintf', '%d', low);
                else
                    adjusted = builtin('sprintf', '%d%08d', high, low);
                end
            end
            decimal = [adjusted, builtin('sprintf', 'e%d', adjusted_scale)];
            if builtin('sscanf', decimal, '%f', 1) == magnitude
                matched = true;
                digits = adjusted;
                scale = adjusted_scale;
                break;
            end
        end
        if matched
            break;
        end
    end

    point = builtin('numel', digits) + scale;
    digits = digits(1:builtin('find', digits ~= '0', 1, 'last'));
    if -6 < point && point <= 0
        output = [sign_text, '0.', zero(builtin('ones', 1, -point)), digits];
    elseif 0 < point && point <= 21
        if builtin('numel', digits) <= point
            output = [sign_text, digits, zero(builtin('ones', 1, point - builtin('numel', digits)))];
        else
            output = [sign_text, digits(1:point), '.', digits(point + 1:end)];
        end
    else
        fraction = '';
        if builtin('numel', digits) > 1
            fraction = ['.', digits(2:end)];
        end
        output = [sign_text, digits(1), fraction, builtin('sprintf', 'e%+d', point - 1)];
    end
end

% Convert temperatures between Celsius and Fahrenheit
function result = to_fahrenheit(celsius)
    result = celsius * 9.0 / 5.0 + 32.0;
    return;
end

function result = to_celsius(fahrenheit)
    result = (fahrenheit - 32.0) * 5.0 / 9.0;
    return;
end

fprintf('%s\n', ut_real_text(to_fahrenheit(37.5)));
fprintf('%s\n', ut_real_text(to_fahrenheit(-17.5)));
fprintf('%s\n', ut_real_text(to_celsius(99.5)));
fprintf('%s\n', ut_real_text(to_celsius(0.5)));
