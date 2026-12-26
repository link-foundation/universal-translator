// The Newbie task explicitly teaches how to run the Text task's example.
// Keep the source programs and binaries in one place and pin both revisions.
export function helloLesson(lesson, greeting) {
  if (
    lesson.exercise !== 19 ||
    lesson.exerciseRevision !== greeting?.revision ||
    lesson.guide !== 'hello-world.md'
  ) {
    throw new Error('Stale Hello world lesson');
  }
  return { ...greeting, revision: lesson.revision };
}
