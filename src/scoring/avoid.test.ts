import { describe, expect, it } from 'vitest';
import {
  AVOID_FACTORS,
  applyAvoidPenalty,
  decodeHtmlEntities,
  findAvoidHits,
  foldText,
} from './avoid.js';

const job = (title: string, description: string | null = null) => ({ title, description });

describe('foldText', () => {
  it('tira acentos e põe em minúsculas', () => {
    expect(foldText('Estágio ÇÃO Sênior')).toBe('estagio cao senior');
  });
});

describe('decodeHtmlEntities', () => {
  it('decodifica entidades nomeadas comuns', () => {
    expect(decodeHtmlEntities('R&amp;D &lt;b&gt; &quot;x&quot; it&apos;s')).toBe(
      'R&D <b> "x" it\'s',
    );
  });

  it('transforma &nbsp; em espaço', () => {
    expect(decodeHtmlEntities('home&nbsp;office')).toBe('home office');
  });

  it('decodifica acentos nomeados (&aacute;, &ccedil;, &atilde;)', () => {
    expect(foldText(decodeHtmlEntities('Est&aacute;gio, a&ccedil;&atilde;o'))).toBe(
      'estagio, acao',
    );
  });

  it('decodifica entidades numéricas decimais e hexadecimais', () => {
    expect(decodeHtmlEntities('Est&#225;gio &#xE9; &#x41;')).toBe('Estágio é A');
  });

  it('não decodifica duas vezes nem mexe em entidade desconhecida ou inválida', () => {
    expect(decodeHtmlEntities('&amp;lt; &foo; &#99999999; &#xZZ;')).toBe(
      '&lt; &foo; &#99999999; &#xZZ;',
    );
  });
});

describe('findAvoidHits: casamento', () => {
  it('casa palavra inteira, sem fuzzy', () => {
    expect(findAvoidHits(['sap'], job('Analista SAP'))).toEqual([{ term: 'sap', where: 'title' }]);
    expect(findAvoidHits(['sap'], job('Do it ASAP'))).toEqual([]);
    expect(findAvoidHits(['sap'], job('Engineer', 'we need it ASAP, sapling'))).toEqual([]);
  });

  it('ignora maiúsculas/minúsculas', () => {
    expect(findAvoidHits(['php'], job('Dev PHP'))).toHaveLength(1);
    expect(findAvoidHits(['PHP'], job('Dev php'))).toHaveLength(1);
  });

  it('ignora acentos nos dois lados', () => {
    expect(findAvoidHits(['estagio'], job('Estágio em TI'))).toEqual([
      { term: 'estagio', where: 'title' },
    ]);
    expect(findAvoidHits(['estágio'], job('Estagio em TI'))).toHaveLength(1);
  });

  it('não casa por prefixo ("estágio" não casa "Estagiário")', () => {
    expect(findAvoidHits(['estágio'], job('Estagiário de TI'))).toEqual([]);
  });

  it('casa quando colado em pontuação ou barra ("PHP/Laravel")', () => {
    expect(findAvoidHits(['php'], job('Dev PHP/Laravel'))).toHaveLength(1);
    expect(findAvoidHits(['php'], job('Dev', 'Stack: (PHP), MySQL.'))).toHaveLength(1);
  });

  it('casa dentro de HTML ("<li>PHP</li>")', () => {
    expect(findAvoidHits(['php'], job('Dev', '<ul><li>PHP</li></ul>'))).toEqual([
      { term: 'php', where: 'description' },
    ]);
  });

  it('não casa quando colado a letra ou dígito', () => {
    expect(findAvoidHits(['php'], job('Dev PHP8'))).toEqual([]);
    expect(findAvoidHits(['php'], job('Dev xPHP'))).toEqual([]);
    expect(findAvoidHits(['php'], job('Dev PHP_'))).toHaveLength(1);
  });

  it('casa termos com várias palavras ("home office")', () => {
    expect(findAvoidHits(['home office'], job('Dev', 'Modelo Home Office, flexível'))).toEqual([
      { term: 'home office', where: 'description' },
    ]);
  });

  it('trata caracteres especiais do termo como literais', () => {
    expect(findAvoidHits(['c++'], job('Dev C++ sênior'))).toHaveLength(1);
    expect(findAvoidHits(['c++'], job('Dev C sênior'))).toEqual([]);
    expect(findAvoidHits(['.net'], job('Dev .NET'))).toHaveLength(1);
    expect(findAvoidHits(['(a|b)'], job('Dev x'))).toEqual([]);
  });

  it('decodifica entidades HTML da descrição antes de casar', () => {
    expect(findAvoidHits(['estagio'], job('Dev', '<p>Est&aacute;gio remunerado</p>'))).toEqual([
      { term: 'estagio', where: 'description' },
    ]);
    expect(findAvoidHits(['r&d'], job('Dev', 'Time de R&amp;D'))).toHaveLength(1);
    expect(findAvoidHits(['home office'], job('Dev', 'home&nbsp;office'))).toHaveLength(1);
  });

  it('só procura em título e descrição (localização é ignorada)', () => {
    expect(findAvoidHits(['php'], job('Dev', 'Node'))).toEqual([]);
  });

  it('descrição nula não quebra', () => {
    expect(findAvoidHits(['php'], job('Dev PHP', null))).toHaveLength(1);
    expect(findAvoidHits(['php'], job('Dev', null))).toEqual([]);
  });

  it('lista vazia é no-op', () => {
    expect(findAvoidHits([], job('Dev PHP', 'PHP'))).toEqual([]);
  });

  it('ignora termo vazio ou que só tem acento combinante (não casa tudo)', () => {
    expect(findAvoidHits(['', '   ', '́'], job('Dev PHP', 'qualquer coisa'))).toEqual([]);
  });
});

describe('findAvoidHits: título, descrição e ordem', () => {
  it('termo no título e na descrição conta uma vez, como título', () => {
    expect(findAvoidHits(['php'], job('Dev PHP', 'Stack PHP e Laravel'))).toEqual([
      { term: 'php', where: 'title' },
    ]);
  });

  it('termo só na descrição vira where=description', () => {
    expect(findAvoidHits(['php'], job('Dev', 'Stack PHP'))).toEqual([
      { term: 'php', where: 'description' },
    ]);
  });

  it('ordena: acertos de título primeiro, depois descrição; ordem do perfil em cada grupo', () => {
    const hits = findAvoidHits(
      ['sap', 'java', 'php', 'cobol'],
      job('Dev PHP e Java', 'Também SAP e COBOL'),
    );
    expect(hits).toEqual([
      { term: 'java', where: 'title' },
      { term: 'php', where: 'title' },
      { term: 'sap', where: 'description' },
      { term: 'cobol', where: 'description' },
    ]);
  });

  it('termos que parecem duplicados contam uma vez (mantém o primeiro, como guardado)', () => {
    expect(findAvoidHits(['php', 'php'], job('Dev PHP'))).toEqual([
      { term: 'php', where: 'title' },
    ]);
    expect(findAvoidHits(['estágio', 'estagio'], job('Estágio'))).toEqual([
      { term: 'estágio', where: 'title' },
    ]);
  });

  it('devolve o termo do perfil, não o texto achado na vaga', () => {
    expect(findAvoidHits(['estagio'], job('ESTÁGIO'))[0]?.term).toBe('estagio');
  });
});

describe('applyAvoidPenalty', () => {
  it('fatores: título 0.5, descrição 0.8', () => {
    expect(AVOID_FACTORS).toEqual({ title: 0.5, description: 0.8 });
  });

  it('sem acertos devolve a base intacta', () => {
    expect(applyAvoidPenalty(92, [])).toEqual({ score: 92, hits: [] });
  });

  it('base 92 + php na descrição → corta 18, score 74', () => {
    expect(applyAvoidPenalty(92, [{ term: 'php', where: 'description' }])).toEqual({
      score: 74,
      hits: [{ term: 'php', where: 'description', points: 18 }],
    });
  });

  it('base 88 + php no título + sap na descrição → 44 e depois 9, score 35', () => {
    expect(
      applyAvoidPenalty(88, [
        { term: 'php', where: 'title' },
        { term: 'sap', where: 'description' },
      ]),
    ).toEqual({
      score: 35,
      hits: [
        { term: 'php', where: 'title', points: 44 },
        { term: 'sap', where: 'description', points: 9 },
      ],
    });
  });

  it('base 48 + estágio no título → 24', () => {
    expect(applyAvoidPenalty(48, [{ term: 'estágio', where: 'title' }]).score).toBe(24);
  });

  it('base 0 → pontos 0 e score 0', () => {
    expect(applyAvoidPenalty(0, [{ term: 'php', where: 'title' }])).toEqual({
      score: 0,
      hits: [{ term: 'php', where: 'title', points: 0 }],
    });
  });

  it('score final = base − soma dos pontos', () => {
    const { score, hits } = applyAvoidPenalty(73, [
      { term: 'a', where: 'title' },
      { term: 'b', where: 'title' },
      { term: 'c', where: 'description' },
    ]);
    expect(score).toBe(73 - hits.reduce((acc, h) => acc + h.points, 0));
  });
});
