mod common_library;
use common_library::{queue_create, queue_enqueue, queue_peek, queue_dequeue, queue_size};

fn main() {
    let mut queue = queue_create();
    queue_enqueue(&mut queue, 1);
    queue_enqueue(&mut queue, 2);
    println!("{}", queue_peek(&queue));
    println!("{}", queue_dequeue(&mut queue));
    println!("{}", queue_dequeue(&mut queue));
    println!("{}", queue_size(&queue));
}
