import { useState } from 'react';
import { useSessao } from '../sessao';

export default function Login() {
  const { entrar } = useSessao();
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await entrar(email.trim(), senha);
    } catch (err) {
      setErro(err.status === 429 ? 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' : err.message);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login">
      <form className="login-caixa" onSubmit={enviar}>
        <h1>SESMT</h1>
        <p className="sutil">Gestão de segurança e saúde no trabalho</p>
        <label>
          E-mail
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label>
          Senha
          <input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} required />
        </label>
        {erro && <p className="erro" role="alert">{erro}</p>}
        <button type="submit" className="primario" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  );
}
