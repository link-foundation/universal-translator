// A complete binary tree in heap order. Preorder traversal with
// a pending-sibling stack or arithmetic parent links, respectively.
const expected = [];
function visit(node, depth) {
  if (node <= 15) {
    expected.push(depth, node);
    visit(2 * node, depth + 1);
    visit(2 * node + 1, depth + 1);
  }
}
visit(1, 0);
export const heapPortrait = {
  pageid: 8914,
  revision: 417826,
  expected,
  js: `let stack = 1;
while (stack > 0) {
 const node = stack % 16;
 stack = Math.trunc(stack / 16);
 let parent = node;
 let depth = 0;
 while (parent > 1) {
  parent = Math.trunc(parent / 2);
  depth++;
 }
 console.log(depth);
 console.log(node);
 if (node < 8) {
  stack = stack * 16 + 2 * node + 1;
  stack = stack * 16 + 2 * node;
 }
}`,
  python: `node = 1
depth = 0
while node > 0:
    print(depth)
    print(node)
    descend = 0
    if node < 8:
        descend = 1
    if descend == 1:
        node = node * 2
        depth = depth + 1
    if descend == 0:
        right = node % 2
        while right == 1:
            node = node // 2
            depth = depth - 1
            right = node % 2
        if node > 0:
            node = node + 1`,
};
