export interface ConcreteLeaf {
  kind: 'Token' | 'Trivia' | 'Error';
  type: string;
  start: number;
  end: number;
  text: string;
}

export interface ConcreteSyntax {
  kind: 'ConcreteSyntax';
  language: string;
  unit: 'utf8';
  start: number;
  end: number;
  children: ConcreteLeaf[];
  productions: {
    kind: 'Production';
    rule: string;
    concept?: string;
    surface?: string;
    syntaxRole?: string;
    start: number;
    end: number;
  }[];
  errors: {
    kind: 'Error';
    start: number;
    end: number;
    message: string;
  }[];
}

export declare function reconstructConcrete(syntax: ConcreteSyntax): string;
