import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../scoring/profile.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../scoring/profile.js')>()),
  loadProfile: vi.fn(),
  saveProfile: vi.fn(),
}));
vi.mock('../../pipeline/rescore.js', () => ({
  rescoreAllJobs: vi.fn(),
}));

import { rescoreAllJobs } from '../../pipeline/rescore.js';
import { loadProfile, profileSchema, saveProfile } from '../../scoring/profile.js';
import { buildApp } from '../server.js';

const mockLoadProfile = vi.mocked(loadProfile);
const mockSaveProfile = vi.mocked(saveProfile);
const mockRescore = vi.mocked(rescoreAllJobs);

const app = buildApp();

// Carrega os plugins (CORS, Swagger) fora do timer do primeiro teste: sob carga
// (CPU/memória disputadas) o cold start chegou a 4,3s dos 5s do testTimeout (#63).
beforeAll(async () => {
  await app.ready();
}, 30_000);

afterAll(async () => {
  await app.close();
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /profile', () => {
  it('retorna o perfil atual', async () => {
    mockLoadProfile.mockReturnValue(profileSchema.parse({ stack: ['node'], avoid: ['php'] }));

    const response = await app.inject({ method: 'GET', url: '/profile' });

    expect(response.statusCode).toBe(200);
    const body = response.json<{ stack: string[]; avoid: string[] }>();
    expect(body.stack).toEqual(['node']);
    expect(body.avoid).toEqual(['php']);
  });
});

describe('PUT /profile', () => {
  it('valida, salva e re-pontua, retornando o perfil e a contagem', async () => {
    mockRescore.mockResolvedValue(7);

    const response = await app.inject({
      method: 'PUT',
      url: '/profile',
      payload: { stack: ['Node'], seniority: 'senior', keywords: ['api'] },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{ profile: { stack: string[] }; rescored: number }>();
    expect(body.rescored).toBe(7);
    expect(body.profile.stack).toEqual(['node']); // normalizado
    expect(mockSaveProfile).toHaveBeenCalledOnce();
    expect(mockRescore).toHaveBeenCalledOnce();
  });

  it('normaliza e devolve avoid (round-trip), salvando e re-pontuando com ele', async () => {
    mockRescore.mockResolvedValue(0);

    const response = await app.inject({
      method: 'PUT',
      url: '/profile',
      payload: { avoid: ['  PHP ', 'Estágio'] },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ profile: { avoid: string[] } }>().profile.avoid).toEqual([
      'php',
      'estágio',
    ]);
    expect(mockSaveProfile).toHaveBeenCalledWith(
      expect.objectContaining({ avoid: ['php', 'estágio'] }),
    );
    expect(mockRescore).toHaveBeenCalledWith(
      expect.objectContaining({ avoid: ['php', 'estágio'] }),
    );
  });

  it('só empresas do Greenhouse mudaram: salva sem re-pontuar (rescored 0)', async () => {
    mockLoadProfile.mockReturnValue(profileSchema.parse({ stack: ['node'] }));

    const response = await app.inject({
      method: 'PUT',
      url: '/profile',
      payload: { stack: ['node'], greenhouseCompanies: [{ name: 'Acme', boardToken: 'ACME' }] },
    });

    expect(response.statusCode).toBe(200);
    const body = response.json<{
      profile: { greenhouseCompanies: { name: string; boardToken: string }[] };
      rescored: number;
    }>();
    expect(body.rescored).toBe(0);
    expect(body.profile.greenhouseCompanies).toEqual([{ name: 'Acme', boardToken: 'acme' }]);
    expect(mockSaveProfile).toHaveBeenCalledOnce();
    expect(mockRescore).not.toHaveBeenCalled();
  });

  it('empresas e critério de score mudaram juntos: re-pontua', async () => {
    mockLoadProfile.mockReturnValue(profileSchema.parse({ stack: ['node'] }));
    mockRescore.mockResolvedValue(3);

    const response = await app.inject({
      method: 'PUT',
      url: '/profile',
      payload: { stack: ['go'], greenhouseCompanies: [] },
    });

    expect(response.json<{ rescored: number }>().rescored).toBe(3);
    expect(mockRescore).toHaveBeenCalledOnce();
  });

  it('empresas inalteradas mas critério de score mudou: re-pontua', async () => {
    mockLoadProfile.mockReturnValue(profileSchema.parse({ stack: ['node'] }));
    mockRescore.mockResolvedValue(2);

    const response = await app.inject({
      method: 'PUT',
      url: '/profile',
      payload: { stack: ['node', 'ts'] },
    });

    expect(response.json<{ rescored: number }>().rescored).toBe(2);
    expect(mockRescore).toHaveBeenCalledOnce();
  });

  it('perfil salvo ilegível: re-pontua por segurança', async () => {
    mockLoadProfile.mockImplementation(() => {
      throw new Error('profile.json inválido');
    });
    mockRescore.mockResolvedValue(1);

    const response = await app.inject({ method: 'PUT', url: '/profile', payload: {} });

    expect(response.statusCode).toBe(200);
    expect(mockRescore).toHaveBeenCalledOnce();
  });

  it('rejeita tokens duplicados de empresas com 400', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/profile',
      payload: {
        greenhouseCompanies: [
          { name: 'A', boardToken: 'acme' },
          { name: 'B', boardToken: 'acme' },
        ],
      },
    });

    expect(response.statusCode).toBe(400);
    expect(mockSaveProfile).not.toHaveBeenCalled();
  });

  it('rejeita perfil inválido com 400 (sem salvar nem re-pontuar)', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/profile',
      payload: { seniority: 'staff' },
    });

    expect(response.statusCode).toBe(400);
    expect(mockSaveProfile).not.toHaveBeenCalled();
    expect(mockRescore).not.toHaveBeenCalled();
  });
});
