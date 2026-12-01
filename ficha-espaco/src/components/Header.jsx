import { CATEGORIES } from '../lib/sheet.js';

export default function Header({ user, isMaster, route, onNav, category, onCategory, left, space, onSpace, onSignOut, offline }) {
  const nav = [
    ['home', 'Fichas'],
    ['party', 'Party'],
    ...(isMaster ? [['mestre', 'Mestre']] : []),
  ];
  return (
    <header className="header">
      <div className="header-in">
        {left}
        <button type="button" className="brand" onClick={() => onNav('home')} aria-label="Ir para as fichas">
          <img src="/icons/icon-192.png" alt="" width="28" height="28" />
          <span>FICHAS</span>
        </button>
        {onCategory ? (
          <div className="pills" role="group" aria-label="Categoria">
            <button type="button" className={`pill${!category ? ' on' : ''}`} onClick={() => onCategory('')}>Todas</button>
            {CATEGORIES.map((c) => (
              <button type="button" key={c.id} className={`pill${category === c.id ? ' on' : ''}`} onClick={() => onCategory(c.id)} title={c.plural}>
                <span aria-hidden="true">{c.icon}</span> <span className="pill-t">{c.label}</span>
              </button>
            ))}
          </div>
        ) : <div className="grow" />}
        {user ? (
          <nav className="nav" aria-label="Principal">
            {nav.map(([k, l]) => (
              <button type="button" key={k} className={`navbtn${route === k ? ' on' : ''}`} onClick={() => onNav(k)}>{l}</button>
            ))}
          </nav>
        ) : null}
        <button type="button" className={`btn btn-ghost btn-sm${space ? ' on' : ''}`} onClick={onSpace} aria-pressed={space} title="Ligar/desligar o fundo galáctico">
          🌌 <span className="hide-s">{space ? 'Espaço: on' : 'Espaço: off'}</span>
        </button>
        {user ? <button type="button" className="btn btn-ghost btn-sm" onClick={onSignOut}>Sair</button> : null}
      </div>
      {offline ? <div className="offline-bar">Sem internet — as fichas abrem somente para leitura.</div> : null}
    </header>
  );
}
