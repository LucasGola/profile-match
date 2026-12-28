import { describe, expect, it } from 'vitest';
import { applyTitleGate, findTitleTerms } from './title.js';

describe('findTitleTerms', () => {
  it('devolve os termos achados no título, stack antes de keywords, como estão no perfil', () => {
    expect(
      findTitleTerms(['node', 'typescript'], ['backend', 'Engineer'], 'Backend Engineer (Node)'),
    ).toEqual(['node', 'backend', 'Engineer']);
  });

  it('só casa palavra inteira: "engineering" não casa "engineer"', () => {
    expect(findTitleTerms([], ['engineer'], 'Engineering Manager')).toEqual([]);
    expect(findTitleTerms([], ['engineer'], 'Software Engineer II')).toEqual(['engineer']);
  });

  it('ignora acentos e caixa, em ambos os lados', () => {
    expect(
      findTitleTerms([], ['back-end', 'desenvolvedor'], 'DESENVOLVEDOR(A) Back-End Sênior'),
    ).toEqual(['back-end', 'desenvolvedor']);
    expect(findTitleTerms([], ['Gestão'], 'Gestao de Projetos')).toEqual(['Gestão']);
  });

  it('decodifica entidades HTML do título antes de casar', () => {
    expect(findTitleTerms([], ['gestão'], 'Gest&atilde;o de Projetos')).toEqual(['gestão']);
  });

  it('não usa fuzzy: "node" casa "Node.js", mas "post" não casa "PostgreSQL"', () => {
    expect(findTitleTerms(['node'], [], 'Node.js Developer')).toEqual(['node']);
    expect(findTitleTerms(['post'], [], 'PostgreSQL DBA')).toEqual([]);
  });

  it.each(['Back End Engineer', 'Backend Engineer', 'Back-End Engineer'])(
    'termo com hífen casa as três grafias: "back-end" casa "%s"',
    (title) => {
      expect(findTitleTerms([], ['back-end'], title)).toEqual(['back-end']);
    },
  );

  it('termo sem hífen não ganha hífen nem espaço: "backend" só casa "Backend"', () => {
    expect(findTitleTerms([], ['backend'], 'Backend Engineer')).toEqual(['backend']);
    expect(findTitleTerms([], ['backend'], 'Back-End Engineer')).toEqual([]);
    expect(findTitleTerms([], ['backend'], 'Back End Engineer')).toEqual([]);
  });

  it('"postgres" e "postgresql" valem um pelo outro, mesmo com os dois no perfil', () => {
    expect(findTitleTerms(['postgres'], [], 'PostgreSQL DBA')).toEqual(['postgres']);
    expect(findTitleTerms(['postgresql'], [], 'Postgres Engineer')).toEqual(['postgresql']);
    expect(findTitleTerms(['postgres', 'postgresql'], [], 'Postgres DBA')).toEqual([
      'postgres',
      'postgresql',
    ]);
  });

  it('em termo composto, plural e gênero valem no último segmento junto da grafia flexível', () => {
    expect(findTitleTerms([], ['full-stack developer'], 'Fullstack Developers')).toEqual([
      'full-stack developer',
    ]);
    expect(findTitleTerms([], ['back-end desenvolvedor'], 'Back End Desenvolvedora')).toEqual([
      'back-end desenvolvedor',
    ]);
  });

  it('termo só de hífen ou espaço é ignorado', () => {
    expect(findTitleTerms(['-'], [' - '], 'Back - End')).toBeNull();
  });

  it('aceita gênero e plural do perfil no título: "desenvolvedor" casa "Pessoa Desenvolvedora" e "engenheiro" casa "Engenheira"', () => {
    expect(
      findTitleTerms([], ['desenvolvedor', 'engenheiro'], 'Pessoa Desenvolvedora Back-end'),
    ).toEqual(['desenvolvedor']);
    expect(findTitleTerms([], ['desenvolvedor', 'engenheiro'], 'Engenheira de Software')).toEqual([
      'engenheiro',
    ]);
  });

  it('a variação vale nos dois sentidos: "desenvolvedora" no perfil casa "Desenvolvedor Pleno"', () => {
    expect(findTitleTerms([], ['desenvolvedora'], 'Desenvolvedor Pleno')).toEqual([
      'desenvolvedora',
    ]);
    expect(findTitleTerms([], ['engenheira'], 'Engenheiros de Dados')).toEqual(['engenheira']);
  });

  it('aceita plural: "api" casa "APIs", "engineer" casa "Engineers", "desenvolvedor" casa "Desenvolvedores"', () => {
    expect(findTitleTerms(['api'], [], 'Especialista em APIs')).toEqual(['api']);
    expect(findTitleTerms([], ['engineer'], 'Software Engineers')).toEqual(['engineer']);
    expect(findTitleTerms([], ['desenvolvedor'], 'Desenvolvedores Java')).toEqual([
      'desenvolvedor',
    ]);
    expect(findTitleTerms([], ['desenvolvedor'], 'Desenvolvedoras Java')).toEqual([
      'desenvolvedor',
    ]);
  });

  it('variações do mesmo termo ("engenheiro" e "engenheira") contam uma vez, com a primeira grafia', () => {
    expect(findTitleTerms([], ['engenheiro', 'engenheira'], 'Engenheira de Dados')).toEqual([
      'engenheiro',
    ]);
    expect(findTitleTerms([], ['desenvolvedora', 'desenvolvedor'], 'Desenvolvedor Go')).toEqual([
      'desenvolvedora',
    ]);
  });

  it('as variações não viram fuzzy: sem outros sufixos nem letras coladas', () => {
    expect(findTitleTerms([], ['engineer'], 'Engineering Manager')).toEqual([]);
    expect(findTitleTerms([], ['engineer'], 'Engineered Systems')).toEqual([]);
    expect(findTitleTerms([], ['desenvolvedor'], 'Desenvolvimento de Software')).toEqual([]);
    expect(findTitleTerms([], ['engenheiro'], 'Engenharia de Dados')).toEqual([]);
    expect(findTitleTerms(['api'], [], 'Rapid Therapist')).toEqual([]);
  });

  it('termo vazio é ignorado e duplicado (por forma dobrada) conta uma vez, com a primeira grafia', () => {
    expect(findTitleTerms(['  ', 'Estágio'], ['estagio', ''], 'Estagio em Dev')).toEqual([
      'Estágio',
    ]);
  });

  it('termo em -or também aceita o plural com "s": "contributor" casa "Contributors"', () => {
    expect(findTitleTerms([], ['contributor'], 'Open Source Contributors')).toEqual([
      'contributor',
    ]);
  });

  it('perfil sem stack nem keywords (ou só termos vazios): null = filtro desligado', () => {
    expect(findTitleTerms([], [], 'Qualquer Título')).toBeNull();
    expect(findTitleTerms([' '], [''], 'Qualquer Título')).toBeNull();
  });

  it('título sem nenhum termo: lista vazia (não null)', () => {
    expect(findTitleTerms(['node'], ['backend'], 'Sales Manager')).toEqual([]);
  });
});

describe('applyTitleGate', () => {
  it('com termos achados mantém a nota', () => {
    expect(applyTitleGate(80, ['node'], 0.7)).toBe(80);
  });

  it('sem termos multiplica pelo fator e arredonda', () => {
    expect(applyTitleGate(80, [], 0.7)).toBe(56);
    expect(applyTitleGate(75, [], 0.7)).toBe(53); // 52.5 → 53
    expect(applyTitleGate(0, [], 0.7)).toBe(0);
  });

  it('fator 1 desliga o corte; fator 0 zera a nota', () => {
    expect(applyTitleGate(80, [], 1)).toBe(80);
    expect(applyTitleGate(80, [], 0)).toBe(0);
  });
});
