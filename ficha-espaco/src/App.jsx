import { useCallback, useEffect, useState } from 'react';
import { configured, supabase } from './supabase.js';
import { checkMaster } from './lib/api.js';
import Header from './components/Header.jsx';
import Login from './components/Login.jsx';
import Home from './components/Home.jsx';
import Sheet from './components/Sheet.jsx';
import Master from './components/Master.jsx';
import Party from './components/Party.jsx';
import ReadView from './components/ReadView.jsx';
import SpaceBg from './components/SpaceBg.jsx';
import { Modal } from './components/ui.jsx';

const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignora */ } };

function parseHash() {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [a, b] = h.split('/');
  if (a === 'ficha' && b) return { name: 'ficha', id: b };
  if (a === 'ler' && b) return { name: 'ler', token: b };
  if (a === 'mestre') return { name: 'mestre' };
  if (a === 'party') return { name: 'party' };
  return { name: 'home' };
}

function useInstall() {
  const [evt, setEvt] = useState(null);
  const [installed, setInstalled] = useState(() => (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true);
  useEffect(() => {
    const on = (e) => { e.preventDefault(); setEvt(e); };
    const done = () => { setInstalled(true); setEvt(null); };
    window.addEventListener('beforeinstallprompt', on);
    window.addEventListener('appinstalled', done);
    return () => { window.removeEventListener('beforeinstallprompt', on); window.removeEventListener('appinstalled', done); };
  }, []);
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return { installed, isIOS, canPrompt: Boolean(evt), prompt: async () => { if (!evt) return; evt.prompt(); await evt.userChoice; setEvt(null); } };
}

function Setup() {
  return (
    <main className="page"><div className="card pad stack">
      <h1>Falta conectar o Supabase</h1>
      <p>Crie o arquivo <code>.env</code> (veja <code>.env.example</code>) com <code>VITE_SUPABASE_URL</code> e <code>VITE_SUPABASE_ANON_KEY</code>. No Vercel, cadastre as duas variáveis em Settings → Environment Variables e faça um novo deploy.</p>
    </div></main>
  );
}

export default function App() {
  const [route, setRoute] = useState(parseHash());
  const [session, setSession] = useState(undefined);
  const [recovery, setRecovery] = useState(false);
  const [isMaster, setIsMaster] = useState(false);
  const [filter, setFilter] = useState('');
  const [theme, setTheme] = useState('humano');
  const [space, setSpace] = useState(() => lsGet('space', 'on') === 'on');
  const [online, setOnline] = useState(navigator.onLine);
  const [installModal, setInstallModal] = useState(false);
  const install = useInstall();
  install.open = () => setInstallModal(true);

  useEffect(() => { const f = () => setRoute(parseHash()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  useEffect(() => { const a = () => setOnline(true), b = () => setOnline(false); window.addEventListener('online', a); window.addEventListener('offline', b); return () => { window.removeEventListener('online', a); window.removeEventListener('offline', b); }; }, []);

  useEffect(() => {
    if (!configured) return undefined;
    supabase.auth.getSession().then(({ data }) => setSession(data.session || null));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s || null);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const uid = session?.user?.id;
  useEffect(() => { if (uid) checkMaster(uid).then(setIsMaster); else setIsMaster(false); }, [uid]);

  // o tema acompanha a categoria (filtro da lista ou categoria da ficha aberta)
  useEffect(() => { if (route.name === 'home') setTheme(filter || 'humano'); else if (route.name === 'mestre' || route.name === 'party') setTheme((t) => t); }, [route.name, filter]);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);

  const nav = useCallback((to) => {
    window.location.hash = to === 'home' ? '#/' : `#/${to}`;
    window.scrollTo({ top: 0 });
  }, []);
  const openChar = useCallback((id) => { window.location.hash = `#/ficha/${id}`; window.scrollTo({ top: 0 }); }, []);
  const toggleSpace = () => setSpace((s) => { lsSet('space', s ? 'off' : 'on'); return !s; });
  const signOut = async () => { await supabase.auth.signOut(); window.location.hash = '#/'; };

  let content;
  const publicRoute = route.name === 'ler';
  if (!configured) content = <Setup />;
  else if (publicRoute) content = <ReadView token={route.token} onTheme={setTheme} />;
  else if (session === undefined) content = <main className="page"><p className="muted pad">Carregando…</p></main>;
  else if (!session || recovery) content = <Login recovery={recovery} />;
  else {
    const user = session.user;
    if (route.name === 'ficha') content = <Sheet key={route.id} id={route.id} user={user} isMaster={isMaster} install={install} onNav={nav} onTheme={setTheme} />;
    else if (route.name === 'mestre') content = isMaster ? <Master user={user} onOpen={openChar} /> : <main className="page"><div className="card pad">Área exclusiva do mestre.</div></main>;
    else if (route.name === 'party') content = <Party user={user} isMaster={isMaster} />;
    else content = <Home user={user} isMaster={isMaster} category={filter} onOpen={openChar} install={install} />;
  }

  const user = session?.user;
  const routeKey = route.name === 'ficha' ? 'home' : route.name;
  return (
    <>
      <SpaceBg on={space} />
      <div className="app">
        <Header user={user} isMaster={isMaster} route={routeKey} onNav={nav}
          category={route.name === 'home' && user ? filter : undefined}
          onCategory={route.name === 'home' && user ? setFilter : undefined}
          space={space} onSpace={toggleSpace} onSignOut={signOut} offline={!online} />
        {content}
        <footer className="footer">Fichas de RPG · Espaço &amp; Aliens</footer>
      </div>
      {installModal ? (
        <Modal title="Instalar app" onClose={() => setInstallModal(false)}>
          {install.isIOS ? <ol className="steps-list"><li>Abra no <strong>Safari</strong>.</li><li>Toque em <strong>Compartilhar</strong>.</li><li>Escolha <strong>Adicionar à Tela de Início</strong>.</li></ol>
            : install.canPrompt ? <button type="button" className="btn btn-primary" onClick={async () => { await install.prompt(); setInstallModal(false); }}>Instalar agora</button>
              : <p>Use o menu do navegador e escolha “Instalar app” ou “Adicionar à tela inicial”.</p>}
        </Modal>
      ) : null}
    </>
  );
}
