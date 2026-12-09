import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Apenas testes unitários; a integração (Testcontainers) tem config própria.
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/*.integration.test.ts'],
    // Limita os workers (#63): o padrão usa quase todos os núcleos (~1,2 GB de pico
    // em 12 CPUs). Com 4, o pico cai para ~0,7 GB e a suíte fica mais estável sob
    // carga. No CI (4 vCPU) o padrão do Vitest já é menor que 4, então não muda.
    // Com pouca memória: `VITEST_MAX_WORKERS=1 npm test`.
    maxWorkers: 4,
    env: {
      // Silencia o logger durante os testes (evita ruído do pino nas saídas).
      LOG_LEVEL: 'silent',
      // URL dummy: o client Prisma é lazy e nunca conecta nos unitários
      // (rotas mockam o repositório). Evita o guard de DATABASE_URL no import.
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
    },
  },
});
