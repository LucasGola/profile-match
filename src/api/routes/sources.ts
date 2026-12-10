import type { FastifyPluginCallback } from 'fastify';
import { listGreenhouseBoards, listSources } from '../../db/job-repository.js';

/** Plugin com as rotas de fontes (`/sources`). */
export const sourceRoutes: FastifyPluginCallback = (app, _opts, done) => {
  app.get('/sources', () => listSources());

  // Status da última coleta de cada board do Greenhouse (para a tela Perfil).
  app.get('/sources/greenhouse/boards', async () => {
    const boards = await listGreenhouseBoards();
    return boards.map(({ boardToken, status, jobCount, checkedAt }) => ({
      boardToken,
      status,
      jobCount,
      checkedAt: checkedAt.toISOString(),
    }));
  });

  done();
};
