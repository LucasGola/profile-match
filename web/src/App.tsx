import { useEffect, useRef, useState } from 'react';
import styles from './App.module.css';
import { useProfile } from './lib/useProfile';
import { Analise } from './screens/Analise';
import { Perfil } from './screens/Perfil';
import { Vagas } from './screens/Vagas';

type TabId = 'vagas' | 'perfil' | 'analise';

const TABS: { id: TabId; label: string }[] = [
  { id: 'vagas', label: 'Vagas' },
  { id: 'perfil', label: 'Perfil' },
  { id: 'analise', label: 'Análise' },
];

export default function App() {
  const [tab, setTab] = useState<TabId>('vagas');
  const profile = useProfile();
  const firstRender = useRef(true);

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
  }, [tab]);

  return (
    <>
      <header className={styles.top}>
        <div className={styles.topInner}>
          <p className={styles.brand}>Profile Match</p>
          <nav className={styles.tabs} aria-label="Seções">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={styles.tab}
                aria-current={t.id === tab ? 'page' : undefined}
                onClick={() => {
                  setTab(t.id);
                }}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className={styles.main}>
        {/* Vagas fica montada para guardar filtros e seleção; ela busca de novo quando o perfil salvo muda. */}
        <Vagas
          active={tab === 'vagas'}
          profile={profile.saved}
          profileVersion={profile.version}
          onEditProfile={() => {
            setTab('perfil');
          }}
        />
        {tab === 'perfil' && <Perfil state={profile} />}
        {tab === 'analise' && <Analise />}
      </main>
    </>
  );
}
