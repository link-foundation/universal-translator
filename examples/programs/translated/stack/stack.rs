mod common_library;
use common_library::{stack_create, stack_push, stack_peek, stack_pop, stack_size};

fn main() {
    let mut stack = stack_create();
    stack_push(&mut stack, 1);
    stack_push(&mut stack, 2);
    println!("{}", stack_peek(&stack));
    println!("{}", stack_pop(&mut stack));
    println!("{}", stack_pop(&mut stack));
    println!("{}", stack_size(&stack));
}
