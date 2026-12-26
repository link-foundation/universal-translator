use strict;
use warnings;
require "./common_library.pl";

my $queue = queue_create();
queue_enqueue($queue, 1);
queue_enqueue($queue, 2);
print(queue_peek($queue) . "\n");
print(queue_dequeue($queue) . "\n");
print(queue_dequeue($queue) . "\n");
print(queue_size($queue) . "\n");
