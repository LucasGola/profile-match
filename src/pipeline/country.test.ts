import { describe, expect, it } from 'vitest';
import { splitCountrySuffix } from './country.js';

const split = (title: string, location: string | null = 'Anywhere in the World') =>
  splitCountrySuffix({ title, location });

describe('splitCountrySuffix', () => {
  it('tira o país do fim do título e o usa como localização', () => {
    expect(split('Senior Software Engineer (Mexico)')).toEqual({
      title: 'Senior Software Engineer',
      location: 'Mexico',
    });
  });

  it('substitui a localização genérica da fonte, mesmo quando ela é nula', () => {
    expect(split('Junior Software Engineer (Brazil)', null).location).toBe('Brazil');
  });

  it('reconhece o país em português e espanhol e devolve o nome em inglês', () => {
    expect(split('Engenheiro de Dados (Brasil)')).toEqual({
      title: 'Engenheiro de Dados',
      location: 'Brazil',
    });
    expect(split('Ingeniero de Datos (México)')).toEqual({
      title: 'Ingeniero de Datos',
      location: 'Mexico',
    });
  });

  it('ignora caixa e acentos', () => {
    expect(split('Dev (MEXICO)').location).toBe('Mexico');
    expect(split('Dev (colômbia)').location).toBe('Colombia');
  });

  it('aceita apelidos comuns (USA, UK)', () => {
    expect(split('Account Executive (USA)').location).toBe('United States');
    expect(split('Account Executive (UK)').location).toBe('United Kingdom');
  });

  it('só olha o último parêntese e ignora espaços ao redor', () => {
    expect(split('Backend Engineer (Ruby) (Chile)  ')).toEqual({
      title: 'Backend Engineer (Ruby)',
      location: 'Chile',
    });
  });

  it.each([
    'Backend Engineer, Source Code: Repository Services (Ruby)',
    'Sales Development Representative (GTM)',
    'Software Engineer (Women Applicants Only)',
    'Software Engineer (Black People Applicants Only)',
    'Software Engineer (Remote - Canada)',
    'Software Engineer (m/f/d)',
    'Software Engineer (Brazil) - Remote',
    'Software Engineer',
    'Software Engineer ()',
  ])('mantém o título "%s" como está', (title) => {
    expect(split(title)).toEqual({ title, location: 'Anywhere in the World' });
  });

  it('não esvazia o título quando ele é só o parêntese', () => {
    expect(split('(Brazil)')).toEqual({ title: '(Brazil)', location: 'Anywhere in the World' });
  });

  it('preserva os demais campos da vaga', () => {
    const job = { title: 'Dev (Chile)', location: null, company: 'Acme', url: 'https://x.com/1' };
    expect(splitCountrySuffix(job)).toEqual({
      title: 'Dev',
      location: 'Chile',
      company: 'Acme',
      url: 'https://x.com/1',
    });
  });
});
