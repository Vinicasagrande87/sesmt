import { useState } from 'react';
import { api } from '../api';
import { useSessao } from '../sessao';
import { Moldura } from '../componentes/Ilustracao';
import { IconeUsuario, IconeCadeado } from '../componentes/Icones';

export default function Login() {
  const { entrar } = useSessao();
  const [modo, setModo] = useState('entrar'); // entrar | esqueci
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [msg, setMsg] = useState({ erro: '', ok: '' });
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setMsg({ erro: '', ok: '' });
    setEnviando(true);
    try {
      if (modo === 'entrar') {
        await entrar(email.trim(), senha);
      } else {
        const r = await api.post('/auth/esqueci', { email: email.trim() });
        setMsg({ erro: '', ok: r.message });
      }
    } catch (err) {
      setMsg({ ok: '', erro: err.status === 429 ? 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' : err.message });
    } finally {
      setEnviando(false);
    }
  }

  function trocarModo(novo) {
    setModo(novo);
    setMsg({ erro: '', ok: '' });
  }

  return (
    <Moldura ilustracao="login" subtitulo="Segurança do Trabalho">
      <form className="login-form" onSubmit={enviar}>
        <h1>{modo === 'entrar' ? 'Bem-vindo' : 'Esqueci minha senha'}</h1>
        <p className="subtitulo">
          {modo === 'entrar' ? 'Entre na sua conta para continuar' : 'Informe seu e-mail para receber um link de nova senha'}
        </p>
        <label className="campo-icone">
          <IconeUsuario />
          <input type="email" placeholder="E-mail" aria-label="E-mail" autoComplete="username"
            value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        {modo === 'entrar' && (
          <>
            <label className="campo-icone">
              <IconeCadeado />
              <input type="password" placeholder="Senha" aria-label="Senha" autoComplete="current-password"
                value={senha} onChange={(e) => setSenha(e.target.value)} required />
            </label>
            <button type="button" className="link-mini" onClick={() => trocarModo('esqueci')}>Esqueci minha senha</button>
          </>
        )}
        {msg.erro && <p className="erro" role="alert">{msg.erro}</p>}
        {msg.ok && <p className="ok" role="status">{msg.ok}</p>}
        <button type="submit" className="primario" disabled={enviando}>
          {enviando ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Enviar link'}
        </button>
        {modo === 'entrar'
          ? <p className="rodape-login">Sem acesso? Fale com o administrador</p>
          : <button type="button" className="link-mini centro" onClick={() => trocarModo('entrar')}>Voltar para o login</button>}
      </form>
    </Moldura>
  );
}
