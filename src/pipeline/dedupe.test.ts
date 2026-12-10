import { describe, expect, it } from 'vitest';
import { splitCountrySuffix } from './country.js';
import { computeDedupeHash, mergeLocations } from './dedupe.js';

/** Hash de uma vaga depois da extração do país, como no pipeline real. */
function hashOf(company: string, title: string): string {
  return computeDedupeHash({ company, title: splitCountrySuffix({ title, location: null }).title });
}

describe('computeDedupeHash', () => {
  const base = { company: 'Acme', title: 'Backend Dev' };

  it('é estável para a mesma entrada', () => {
    expect(computeDedupeHash(base)).toBe(computeDedupeHash(base));
  });

  it('ignora diferença de caixa e espaços redundantes', () => {
    expect(computeDedupeHash({ company: '  ACME  ', title: 'backend   dev' })).toBe(
      computeDedupeHash(base),
    );
  });

  it('ignora a url: o hash só depende de empresa e título', () => {
    const withUrl = { ...base, url: 'https://x.com/1' };
    const otherUrl = { ...base, url: 'https://x.com/2' };
    expect(computeDedupeHash(withUrl)).toBe(computeDedupeHash(otherUrl));
  });

  it('não colide ao deslocar o limite entre campos (separador NUL)', () => {
    const a = computeDedupeHash({ company: 'ab', title: 'c' });
    const b = computeDedupeHash({ company: 'a', title: 'bc' });
    expect(a).not.toBe(b);
  });

  describe('vagas que devem virar uma só', () => {
    it('mesma vaga do WWR com e sem query string na url (utm)', () => {
      const clean = {
        company: 'Acme',
        title: 'Consumer Engineering Lead',
        url: 'https://weworkremotely.com/remote-jobs/acme-consumer-engineering',
      };
      const utm = {
        ...clean,
        url: `${clean.url}?utm_source=rss&utm_medium=feed&utm_campaign=rss_feed`,
      };
      expect(computeDedupeHash(clean)).toBe(computeDedupeHash(utm));
    });

    it('repost do WWR com slug terminado em -1', () => {
      const original = {
        company: 'Twilio',
        title: 'Phone Number Specialist',
        url: 'https://weworkremotely.com/remote-jobs/twilio-phone-number-specialist-1',
      };
      const repost = { ...original, url: `${original.url}-1` };
      expect(computeDedupeHash(original)).toBe(computeDedupeHash(repost));
    });

    it('mesma vaga publicada por país: "(Mexico)" e "(Brazil)" no fim do título', () => {
      expect(hashOf('Sezzle', 'Senior Software Engineer (Mexico)')).toBe(
        hashOf('Sezzle', 'Senior Software Engineer (Brazil)'),
      );
      expect(hashOf('Sezzle', 'Senior Software Engineer (Colombia)')).toBe(
        hashOf('Sezzle', 'Senior Software Engineer'),
      );
    });

    it('erro de digitação por espaço: "BackendEngineer" e "Backend Engineer"', () => {
      expect(hashOf('GitLab', 'Backend Engineer, Source Code: Repository Services (Ruby)')).toBe(
        hashOf('GitLab', 'BackendEngineer, Source Code: Repository Services (Ruby)'),
      );
    });

    it('mesma vaga do Greenhouse em vários locais (só a localização muda)', () => {
      const title = 'Product Counseling & Privacy Manager';
      const madrid = {
        company: 'Wellhub',
        title,
        location: 'Spain (Madrid - Hybrid)',
        url: 'https://h/1',
      };
      const lisbon = {
        company: 'Wellhub',
        title,
        location: 'Portugal (Lisbon - Hybrid)',
        url: 'https://h/2',
      };
      expect(computeDedupeHash(madrid)).toBe(computeDedupeHash(lisbon));
    });

    it('acentos: "Desenvolvedor Sênior" e "Desenvolvedor Senior"', () => {
      expect(hashOf('Acme', 'Desenvolvedor Sênior')).toBe(hashOf('Acme', 'Desenvolvedor Senior'));
    });
  });

  describe('vagas que NÃO podem virar uma só', () => {
    it('parênteses que não são país mudam a vaga (Women x Black People)', () => {
      expect(
        hashOf('Grupo QuintoAndar', 'Senior Platform Engineer (Women Applicants Only)'),
      ).not.toBe(
        hashOf('Grupo QuintoAndar', 'Senior Platform Engineer (Black People Applicants Only)'),
      );
    });

    it('parênteses de especialização mudam a vaga (GovTech x State & Local Government)', () => {
      expect(hashOf('Applied', 'Applied AI Architect, Public Sector (GovTech)')).not.toBe(
        hashOf('Applied', 'Applied AI Architect, Public Sector (State & Local Government)'),
      );
    });

    it('mesmo título em empresas diferentes', () => {
      expect(hashOf('Acme', 'Backend Engineer')).not.toBe(hashOf('Globex', 'Backend Engineer'));
    });
  });
});

describe('mergeLocations', () => {
  it('junta as localizações distintas na ordem da primeira aparição', () => {
    expect(mergeLocations('Spain', 'Portugal', 'Italy')).toBe('Spain; Portugal; Italy');
  });

  it('ignora nulos e vazios e devolve null quando não sobra nada', () => {
    expect(mergeLocations(null, '  ', undefined)).toBeNull();
    expect(mergeLocations(null, 'Brazil', '')).toBe('Brazil');
  });

  it('não repete valor, ignorando caixa e espaços nas pontas', () => {
    expect(mergeLocations('Brazil', ' brazil ', 'BRAZIL')).toBe('Brazil');
  });

  it('não repete partes de uma junção anterior', () => {
    expect(mergeLocations('Spain; Portugal', 'portugal', 'Italy')).toBe('Spain; Portugal; Italy');
  });
});
