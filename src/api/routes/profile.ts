import { isDeepStrictEqual } from 'node:util';
import type { FastifyPluginCallback } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { rescoreAllJobs } from '../../pipeline/rescore.js';
import { loadProfile, profileSchema, saveProfile, type Profile } from '../../scoring/profile.js';

/** Perfil sem as empresas do Greenhouse (o que de fato influencia o score). */
function withoutCompanies({ greenhouseCompanies: _ignored, ...scoring }: Profile) {
  return scoring;
}

/** Perfil salvo hoje, ou undefined se o arquivo estiver ausente/ilegível. */
function loadPreviousProfile(): Profile | undefined {
  try {
    return loadProfile();
  } catch {
    return undefined;
  }
}

/** Plugin com as rotas de perfil (`/profile`). */
export const profileRoutes: FastifyPluginCallback = (app, _opts, done) => {
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.get('/profile', () => loadProfile());

  typed.put('/profile', { schema: { body: profileSchema } }, async (request) => {
    const profile = request.body;
    const previous = loadPreviousProfile();
    saveProfile(profile);
    // Só as empresas do Greenhouse mudaram → o score não muda, então não re-pontua.
    const onlyCompaniesChanged =
      previous !== undefined &&
      isDeepStrictEqual(withoutCompanies(previous), withoutCompanies(profile));
    // Perfil mudou → re-pontua as vagas já coletadas para refletir na hora.
    const rescored = onlyCompaniesChanged ? 0 : await rescoreAllJobs(profile);
    return { profile, rescored };
  });

  done();
};
