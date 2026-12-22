import { describe, expect, it } from 'vitest';
import {
  decodeHtmlEntities,
  flexibleTermPattern,
  foldText,
  normalizeText,
  wholeWordPattern,
} from './text.js';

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

describe('normalizeText', () => {
  it('decodifica entidades e depois tira acentos/caixa', () => {
    expect(normalizeText('Est&aacute;gio&nbsp;em TI &amp; Sênior')).toBe('estagio em ti & senior');
  });
});

describe('wholeWordPattern', () => {
  it('casa palavra inteira, não colada a letra ou dígito', () => {
    expect(wholeWordPattern('php').test('dev php/laravel')).toBe(true);
    expect(wholeWordPattern('php').test('dev php8')).toBe(false);
    expect(wholeWordPattern('php').test('dev xphp')).toBe(false);
  });

  it('trata letra acentuada como letra (sem \\b ASCII)', () => {
    // Texto já dobrado: o "ã" virou "a"; um termo dobrado não casa colado a letra.
    expect(wholeWordPattern('integra').test('integracao')).toBe(false);
    // Sem dobrar, "é" continua sendo letra e impede o casamento.
    expect(wholeWordPattern('caf').test('café')).toBe(false);
  });

  it('trata caracteres especiais do termo como literais', () => {
    expect(wholeWordPattern('c++').test('dev c++ senior')).toBe(true);
    expect(wholeWordPattern('c++').test('dev c senior')).toBe(false);
    expect(wholeWordPattern('(a|b)').test('dev x')).toBe(false);
  });
});

describe('flexibleTermPattern', () => {
  const matches = (term: string, text: string) =>
    flexibleTermPattern(term)?.test(normalizeText(text)) === true;

  it('palavra inteira: não casa dentro de outra palavra', () => {
    expect(matches('node', 'the model')).toBe(false);
    expect(matches('ts', 'unit tests')).toBe(false);
    expect(matches('node', 'Node.js')).toBe(true);
  });

  it('hífen, espaço e nada são intercambiáveis dentro do termo', () => {
    for (const text of ['back-end', 'back end', 'backend']) {
      expect(matches('back-end', text)).toBe(true);
      expect(matches('back end', text)).toBe(true);
    }
    // A flexão vale dentro do termo escrito: "backend" (sem separador) não vira "back-end".
    expect(matches('backend', 'back-end')).toBe(false);
  });

  it('plural simples no fim: "s" e "es"', () => {
    expect(matches('api', 'APIs')).toBe(true);
    expect(matches('index', 'indexes')).toBe(true);
    expect(matches('api', 'apis rest')).toBe(true);
    expect(matches('api', 'apix')).toBe(false);
  });

  it('símbolos de tech são escapados e a fronteira vale depois do símbolo', () => {
    expect(matches('c++', 'C++')).toBe(true);
    expect(matches('c++', 'c++, java')).toBe(true);
    expect(matches('c#', 'C# and F#')).toBe(true);
    expect(matches('.net', 'on .NET 8')).toBe(true);
    expect(matches('node.js', 'Node.js')).toBe(true);
    expect(matches('node.js', 'nodexjs')).toBe(false);
    expect(matches('c++', 'c')).toBe(false);
  });

  it('ignora acentos e caixa do termo e do texto', () => {
    expect(matches('Integração', 'integracao de sistemas')).toBe(true);
  });

  it('termo vazio ou só de separadores devolve null', () => {
    expect(flexibleTermPattern('')).toBeNull();
    expect(flexibleTermPattern('  - ')).toBeNull();
  });
});
