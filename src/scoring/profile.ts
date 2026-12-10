import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';
import { logger } from '../logger.js';
import { DEFAULT_GREENHOUSE_COMPANIES } from '../sources/greenhouse/companies.js';
import {
  DEFAULT_MATCHING,
  DEFAULT_REMOTE_TERMS,
  DEFAULT_SENIORITY_TERMS,
  DEFAULT_WEIGHTS,
} from './scoring-config.js';

/** Normaliza termos: trim + minúsculas, sem vazios. */
function normalizeTerms(terms: string[]): string[] {
  return terms.map((term) => term.trim().toLowerCase()).filter((term) => term.length > 0);
}

/** Lista de termos com um default (aplicado quando ausente). */
function termList(defaultTerms: string[] = []) {
  return z.array(z.string()).default(defaultTerms).transform(normalizeTerms);
}

/** Pesos dos critérios (cada campo tem default). */
const weightsSchema = z.object({
  stack: z.number().nonnegative().default(DEFAULT_WEIGHTS.stack),
  seniority: z.number().nonnegative().default(DEFAULT_WEIGHTS.seniority),
  remote: z.number().nonnegative().default(DEFAULT_WEIGHTS.remote),
  keywords: z.number().nonnegative().default(DEFAULT_WEIGHTS.keywords),
});

/** Termos de senioridade por nível. */
const seniorityTermsSchema = z.object({
  senior: termList(DEFAULT_SENIORITY_TERMS.senior),
  mid: termList(DEFAULT_SENIORITY_TERMS.mid),
  junior: termList(DEFAULT_SENIORITY_TERMS.junior),
});

/** Parâmetros de matching (detecção e fuzzy). */
const matchingSchema = z.object({
  fuzzyThreshold: z.number().min(0).max(1).default(DEFAULT_MATCHING.fuzzyThreshold),
  unknownSeniorityScore: z.number().min(0).max(1).default(DEFAULT_MATCHING.unknownSeniorityScore),
  seniorityTerms: seniorityTermsSchema.default(() => seniorityTermsSchema.parse({})),
  remoteTerms: termList(DEFAULT_REMOTE_TERMS),
  titleFactor: z.number().min(0).max(1).default(DEFAULT_MATCHING.titleFactor),
});

/** Empresa cujo board do Greenhouse é coletado (token em minúsculas, só [a-z0-9_-]). */
const greenhouseCompanySchema = z.object({
  name: z.string().trim().min(1, 'nome da empresa não pode ser vazio'),
  boardToken: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9][a-z0-9_-]*$/,
      'token do board inválido: use letras, números, "-" ou "_", começando por letra ou número',
    ),
});

/** Lista de empresas do Greenhouse, sem tokens repetidos (lista vazia é válida). */
const greenhouseCompaniesSchema = z.array(greenhouseCompanySchema).superRefine((companies, ctx) => {
  const seen = new Set<string>();
  companies.forEach((company, index) => {
    if (seen.has(company.boardToken)) {
      ctx.addIssue({
        code: 'custom',
        path: [index, 'boardToken'],
        message: `token de board duplicado: "${company.boardToken}"`,
      });
    }
    seen.add(company.boardToken);
  });
});

/**
 * Perfil de busca do usuário: o que ele procura numa vaga E como as vagas são
 * pontuadas. Tudo é configurável via `profile.json`; campos ausentes usam os
 * defaults.
 */
export const profileSchema = z.object({
  /** Tecnologias desejadas (ex.: "typescript", "node"). */
  stack: termList(),
  /** Senioridade desejada (null = indiferente). */
  seniority: z.enum(['junior', 'mid', 'senior']).nullable().default(null),
  /** Palavras-chave que agregam relevância. */
  keywords: termList(),
  /** Preferência de tipo de vaga: true = remoto, false = presencial, null = aceita remoto ou presencial. */
  remote: z.boolean().nullable().default(true),
  /** Termos a evitar: vaga que cita um deles (palavra inteira, título ou descrição) tem o score cortado. */
  avoid: termList(),
  /** Pesos de cada critério no score. */
  weights: weightsSchema.default(() => weightsSchema.parse({})),
  /** Regras de detecção e fuzzy. */
  matching: matchingSchema.default(() => matchingSchema.parse({})),
  /**
   * Empresas cujos boards do Greenhouse são coletados. Não influencia o score.
   * Lista vazia = o Greenhouse não coleta nada.
   */
  greenhouseCompanies: greenhouseCompaniesSchema.default(() =>
    DEFAULT_GREENHOUSE_COMPANIES.map((company) => ({ ...company })),
  ),
});

export type Profile = z.infer<typeof profileSchema>;

/** Perfil padrão: usado quando não há profile.json configurado. */
export const defaultProfile: Profile = profileSchema.parse({});

/**
 * Carrega o perfil de `profile.json` (caminho configurável via PROFILE_PATH).
 * Se o arquivo não existir, cai no perfil padrão. Valida com o schema.
 */
export function loadProfile(): Profile {
  const path = process.env['PROFILE_PATH'] ?? 'profile.json';

  if (!existsSync(path)) {
    logger.warn({ path }, 'profile.json não encontrado; usando perfil padrão');
    return defaultProfile;
  }

  const raw: unknown = JSON.parse(readFileSync(path, 'utf8'));
  return profileSchema.parse(raw);
}

/** Grava o perfil em `profile.json` (caminho via PROFILE_PATH). */
export function saveProfile(profile: Profile): void {
  const path = process.env['PROFILE_PATH'] ?? 'profile.json';
  writeFileSync(path, `${JSON.stringify(profile, null, 2)}\n`, 'utf8');
}
