import { useState } from 'react';
import { supabase } from '../supabase.js';
import { Btn, Field } from './ui.jsx';

export function Banner({ title, sub }) {
  return (
    <div className="banner">
      <img src="/banner.jpg" alt="" />
      <div className="banner-fade" />
      {title ? (
        <div className="banner-text">
          <h1>{title}</h1>
          {sub ? <p>{sub}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

export default function Login({ recovery }) {
  const [mode, setMode] = useState(recovery ? 'nova' : 'entrar');
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setErr(''); setMsg(''); setBusy(true);
    try {
      if (mode === 'entrar') {
        const { error } = await supabase.auth.signInWithPassword({ email, password: pass });
        if (error) throw error;
      } else if (mode === 'criar') {
        if (pass.length < 6) throw new Error('A senha precisa de pelo menos 6 caracteres.');
        const { data, error } = await supabase.auth.signUp({ email, password: pass });
        if (error) throw error;
        if (!data.session) setMsg('Conta criada! Confira seu e-mail para confirmar o cadastro e depois entre.');
      } else if (mode === 'esqueci') {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setMsg('Enviamos um link para você redefinir a senha. Confira seu e-mail.');
      } else if (mode === 'nova') {
        if (pass.length < 6) throw new Error('A senha precisa de pelo menos 6 caracteres.');
        const { error } = await supabase.auth.updateUser({ password: pass });
        if (error) throw error;
        setMsg('Senha alterada! Você já pode usar o app.');
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch (e2) {
      const m = String(e2.message || e2);
      setErr(/invalid login/i.test(m) ? 'E-mail ou senha incorretos.' : m);
    } finally { setBusy(false); }
  }

  const titles = { entrar: 'Entrar', criar: 'Criar conta', esqueci: 'Esqueci minha senha', nova: 'Nova senha' };
  return (
    <main className="login">
      <Banner title="Fichas de RPG" sub="Humanos · Aliens · Predadores Apex" />
      <form className="card login-card" onSubmit={submit}>
        <h2>{titles[mode]}</h2>
        {mode !== 'nova' ? (
          <Field label="E-mail"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        ) : null}
        {mode !== 'esqueci' ? (
          <Field label={mode === 'nova' ? 'Nova senha' : 'Senha'}>
            <input className="input" type="password" autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'} required value={pass} onChange={(e) => setPass(e.target.value)} />
          </Field>
        ) : null}
        {err ? <p className="msg err" role="alert">{err}</p> : null}
        {msg ? <p className="msg ok">{msg}</p> : null}
        <Btn variant="primary" type="submit" disabled={busy}>{busy ? 'Aguarde…' : titles[mode]}</Btn>
        {mode !== 'nova' ? (
          <div className="login-links">
            {mode !== 'entrar' ? <button type="button" className="link" onClick={() => setMode('entrar')}>Já tenho conta</button> : null}
            {mode !== 'criar' ? <button type="button" className="link" onClick={() => setMode('criar')}>Criar conta</button> : null}
            {mode !== 'esqueci' ? <button type="button" className="link" onClick={() => setMode('esqueci')}>Esqueci minha senha</button> : null}
          </div>
        ) : null}
      </form>
    </main>
  );
}
