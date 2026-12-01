import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { ToastProvider } from './components/Toast.jsx';
import './styles.css';

class Boundary extends React.Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <main className="page"><div className="card pad stack">
        <h1>Algo deu errado</h1>
        <p>O app encontrou um erro inesperado. Suas alterações já salvas estão seguras.</p>
        <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>Recarregar</button>
        <pre className="muted">{String(this.state.err?.message || this.state.err)}</pre>
      </div></main>
    );
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode><Boundary><ToastProvider><App /></ToastProvider></Boundary></React.StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
