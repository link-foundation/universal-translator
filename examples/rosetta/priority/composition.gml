// A callable is a list of unary operations in evaluation order.
// Copy both lists so later compositions keep the originals intact.
function compose(outer, inner) {
    var steps = array_create(array_length(inner) + array_length(outer), 0);
    for (var i = 0; i < array_length(inner); i += 1) {
        steps[i] = inner[i];
    }
    for (var j = 0; j < array_length(outer); j += 1) {
        steps[array_length(inner) + j] = outer[j];
    }
    return steps;
}

function apply(steps, n) {
    var result = n;
    for (var i = 0; i < array_length(steps); i += 1) {
        if (steps[i] == 0) {
            result = result * result;
        } else {
            result = result + 1;
        }
    }
    return result;
}

var square = [0];
var add_one = [1];
var square_after_add = compose(square, add_one);
var add_after_square = compose(add_one, square);
show_debug_message(apply(square_after_add, 4));
show_debug_message(apply(add_after_square, 4));
show_debug_message(apply(compose(square_after_add, add_after_square), 2));
