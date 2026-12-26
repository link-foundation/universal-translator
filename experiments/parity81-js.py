p='js/src/formal/argument-passing.js'
s=open(p).read().replace("  'objc',","  'objc',\n  'd',\n  'vb',\n  'gml',").replace("['rust', 'cpp']","['rust', 'cpp', 'swift', 'nim']").replace("to !== 'rust'","!['rust','swift'].includes(to)")
open(p,'w').write(s)
p='js/src/formal/rules.js'
s=open(p).read().replace("            id !== 'rust' ||\n            !item.parameters.some(","            !item.parameters.some(")
open(p,'w').write(s)
p='js/src/formal/parser.js'
s=open(p).read().replace("    const parameterName = this.expectName();\n    const annotated", """    const phpReference = this.syntax.id === 'php' && this.accept('&');
    const parameterName = this.expectName();
    const annotated""").replace("    const byReference =\n      annotated", "    const rustBorrow =\n      annotated").replace("    if (byReference) {\n      this.position += 2;","    if (rustBorrow) {\n      this.position += 2;").replace("    const type = annotated ? this.typeExpression() : undefined;", """    const byReference = phpReference || rustBorrow ||
      (annotated && this.syntax.id === 'swift' && this.accept('inout')) ||
      (annotated && this.syntax.id === 'nim' && this.accept('var'));
    const type = annotated ? this.typeExpression() : undefined;""").replace("      // Where \"=\" compares", """      // The inout parameter already carries the passing convention.
      if (this.syntax.id === 'swift') {
        this.accept('&');
      }
      // Where "=" compares""")
open(p,'w').write(s)
p='js/src/formal/annotations.js'
s=open(p).read().replace("  return { name, type: prefixType(syntax.id, words.join(' ')) };","""  const type = prefixType(syntax.id, words.join(' '));
  if (syntax.id === 'cpp' && words.at(-1) === '&' && !words.includes('const') && type?.startsWith('array')) {
    return { name, type, passing: 'mutable-reference' };
  }
  return { name, type };""")
open(p,'w').write(s)
p='js/src/formal/emitter.js'
s=open(p).read().replace("        if (this.id === 'cpp') {\n          return `${written}&`;", """        if (this.id === 'swift') {
          return `inout ${written}`;
        }
        if (this.id === 'nim') {
          return `var ${written}`;
        }
        if (this.id === 'cpp') {
          return `${written}&`;""").replace('render(parameter.name, parameterType(parameter), parameter.type)','render(parameter.name, parameterType(parameter), parameter.type, parameter.passing)')
open(p,'w').write(s)
p='js/src/formal/statement-spellings.js'
s=open(p).read().replace("typed((id) => `$${id}`)","typed((id, _type, _meta, passing) => `${passing === 'mutable-reference' ? '&' : ''}$${id}`)")
open(p,'w').write(s)
p='js/src/formal/array-spellings.js'
s=open(p).read().replace("    callArgument(value) {","""    callArgument(value) {
      if (this.id === 'swift' && ['mutable-reference','reborrow'].includes(value.passing)) {
        return `&${this.expression(value)}`;
      }""")
open(p,'w').write(s)
