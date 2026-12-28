import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_GREENHOUSE_COMPANIES } from '../sources/greenhouse/companies.js';
import { defaultProfile, loadProfile, profileSchema } from './profile.js';
import { DEFAULT_MATCHING, DEFAULT_WEIGHTS } from './scoring-config.js';

describe('profileSchema', () => {
  it('aplica defaults para campos ausentes', () => {
    const profile = profileSchema.parse({});
    expect(profile).toMatchObject({ stack: [], seniority: null, keywords: [], remote: true });
    expect(profile.weights).toEqual(DEFAULT_WEIGHTS);
    expect(profile.matching.unknownSeniorityScore).toBe(DEFAULT_MATCHING.unknownSeniorityScore);
    expect(profile.matching.remoteTerms).toEqual(DEFAULT_MATCHING.remoteTerms);
  });

  it('aceita remote null (remoto ou presencial) e mantém null', () => {
    expect(profileSchema.parse({ remote: null }).remote).toBeNull();
    expect(profileSchema.parse({ remote: false }).remote).toBe(false);
  });

  it('normaliza stack/keywords (trim + minúsculas)', () => {
    const profile = profileSchema.parse({ stack: ['  TypeScript ', 'NODE'], keywords: ['API'] });
    expect(profile.stack).toEqual(['typescript', 'node']);
    expect(profile.keywords).toEqual(['api']);
  });

  it('avoid: default [] e normaliza (trim + minúsculas, sem vazios)', () => {
    expect(profileSchema.parse({}).avoid).toEqual([]);
    expect(profileSchema.parse({ avoid: ['  PHP ', 'Home Office', ' '] }).avoid).toEqual([
      'php',
      'home office',
    ]);
  });

  it('rejeita senioridade inválida', () => {
    expect(() => profileSchema.parse({ seniority: 'staff' })).toThrow();
  });

  it('aceita weights parciais, preenchendo os demais com default', () => {
    const profile = profileSchema.parse({ weights: { stack: 10 } });
    expect(profile.weights.stack).toBe(10);
    expect(profile.weights.keywords).toBe(DEFAULT_WEIGHTS.keywords);
  });

  it('aceita matching customizado (nota e termos)', () => {
    const profile = profileSchema.parse({
      matching: { unknownSeniorityScore: 0.1, remoteTerms: ['Teletrabalho'] },
    });
    expect(profile.matching.unknownSeniorityScore).toBe(0.1);
    expect(profile.matching.remoteTerms).toEqual(['teletrabalho']);
    // termo não informado herda o default:
    expect(profile.matching.seniorityTerms.senior).toContain('senior');
  });

  it('rejeita unknownSeniorityScore fora de 0..1', () => {
    expect(() => profileSchema.parse({ matching: { unknownSeniorityScore: 2 } })).toThrow();
  });

  it('perfil antigo com matching.fuzzyThreshold carrega e o campo é descartado', () => {
    const profile = profileSchema.parse({ matching: { fuzzyThreshold: 0.3 } });
    expect(profile.matching).not.toHaveProperty('fuzzyThreshold');
    expect(profile.matching.titleFactor).toBe(DEFAULT_MATCHING.titleFactor);
  });

  it('matching.titleFactor: default 0,7, aceita 0..1 e rejeita fora disso', () => {
    expect(profileSchema.parse({}).matching.titleFactor).toBe(0.7);
    expect(
      profileSchema.parse({ matching: { unknownSeniorityScore: 0.2 } }).matching.titleFactor,
    ).toBe(0.7);
    expect(profileSchema.parse({ matching: { titleFactor: 1 } }).matching.titleFactor).toBe(1);
    expect(profileSchema.parse({ matching: { titleFactor: 0 } }).matching.titleFactor).toBe(0);
    expect(() => profileSchema.parse({ matching: { titleFactor: 1.1 } })).toThrow();
    expect(() => profileSchema.parse({ matching: { titleFactor: -0.1 } })).toThrow();
  });
});

describe('profileSchema.greenhouseCompanies', () => {
  it('default: as 10 empresas padrão', () => {
    const { greenhouseCompanies } = profileSchema.parse({});
    expect(greenhouseCompanies).toEqual(DEFAULT_GREENHOUSE_COMPANIES);
    expect(greenhouseCompanies).toHaveLength(10);
  });

  it('o default não compartilha referência com a constante', () => {
    const { greenhouseCompanies } = profileSchema.parse({});
    expect(greenhouseCompanies).not.toBe(DEFAULT_GREENHOUSE_COMPANIES);
    expect(greenhouseCompanies[0]).not.toBe(DEFAULT_GREENHOUSE_COMPANIES[0]);
  });

  it('normaliza nome (trim) e token (trim + minúsculas)', () => {
    const { greenhouseCompanies } = profileSchema.parse({
      greenhouseCompanies: [{ name: '  Acme  ', boardToken: '  Acme_Corp-1 ' }],
    });
    expect(greenhouseCompanies).toEqual([{ name: 'Acme', boardToken: 'acme_corp-1' }]);
  });

  it('rejeita token inválido', () => {
    for (const boardToken of ['', 'com espaço', '-comeca', '_comeca', 'a/b', 'acentuação']) {
      expect(() =>
        profileSchema.parse({ greenhouseCompanies: [{ name: 'X', boardToken }] }),
      ).toThrow();
    }
  });

  it('rejeita nome vazio', () => {
    expect(() =>
      profileSchema.parse({ greenhouseCompanies: [{ name: '   ', boardToken: 'x' }] }),
    ).toThrow();
  });

  it('rejeita tokens duplicados (mesmo após normalizar)', () => {
    const result = profileSchema.safeParse({
      greenhouseCompanies: [
        { name: 'A', boardToken: 'acme' },
        { name: 'B', boardToken: ' ACME ' },
      ],
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain('duplicado');
    expect(result.error?.issues[0]?.path).toEqual(['greenhouseCompanies', 1, 'boardToken']);
  });

  it('aceita lista vazia (Greenhouse não coleta nada)', () => {
    expect(profileSchema.parse({ greenhouseCompanies: [] }).greenhouseCompanies).toEqual([]);
  });
});

describe('loadProfile', () => {
  const original = process.env['PROFILE_PATH'];
  afterEach(() => {
    if (original === undefined) delete process.env['PROFILE_PATH'];
    else process.env['PROFILE_PATH'] = original;
  });

  it('usa o perfil padrão quando o arquivo não existe', () => {
    process.env['PROFILE_PATH'] = 'nao-existe-xyz-123.json';
    expect(loadProfile()).toEqual(defaultProfile);
  });

  it('carrega e valida o profile.example.json', () => {
    process.env['PROFILE_PATH'] = 'profile.example.json';
    const profile = loadProfile();
    expect(profile.stack.length).toBeGreaterThan(0);
    expect(profile.greenhouseCompanies).toEqual(DEFAULT_GREENHOUSE_COMPANIES);
  });
});
