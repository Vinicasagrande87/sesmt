import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useSessao } from '../sessao';
import { GRUPOS, EPI } from '../modulos';
import { formatarData } from '../formato';
import {
  IconeCalendario, IconePainel, IconeCapacete, IconePessoas, IconeRisco, IconeFogo, IconePrancheta, IconeEngrenagem, IconeEscudo, IconeGrade
} from './Icones';

// Barra lateral verde: logo e "Início" (voltam para a home), os favoritos de cada usuário e "Todos" (gaveta com todos os módulos)
export const ICONE_GRUPO = { Pessoas: IconePessoas, 'Riscos e laudos': IconeRisco, 'Emergência': IconeFogo, 'Gestão': IconePrancheta, Sistema: IconeEngrenagem };

// Atalho de um módulo pela chave: nome, rota e ícone do grupo
export function atalhoDe(chave) {
  if (chave === 'epi') return { ...EPI, para: '/epi', Icone: IconeCapacete };
  const g = GRUPOS.find((x) => x.modulos.some((m) => m.chave === chave));
  if (!g) return null;
  const m = g.modulos.find((x) => x.chave === chave);
  return { ...m, para: `/modulo/${m.chave}`, Icone: ICONE_GRUPO[g.nome] || IconePrancheta };
}

// Logo da instituição: gravado no banco (npm run enviar-marca) e servido em /marca/simbolo, ou VITE_LOGO_URL;
// se não houver, o escudo dourado
const LOGO = import.meta.env.VITE_LOGO_URL || '/marca/simbolo';
function Logo() {
  const [falhou, setFalhou] = useState(false);
  return falhou ? <IconeEscudo /> : <img src={LOGO} alt="" onError={() => setFalhou(true)} />;
}

const iniciais = (nome) => String(nome || '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

// Fecha ao clicar fora ou apertar Esc
function useFecharFora(aberto, fechar) {
  const ref = useRef(null);
  useEffect(() => {
    if (!aberto) return undefined;
    const fora = (e) => { if (ref.current && !ref.current.contains(e.target)) fechar(); };
    const esc = (e) => { if (e.key === 'Escape') fechar(); };
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fora); document.removeEventListener('keydown', esc); };
  }, [aberto]); // eslint-disable-line react-hooks/exhaustive-deps
  return ref;
}

export default function Layout() {
  const { usuario, favoritos } = useSessao();
  const { pathname } = useLocation();
  const [aberto, setAberto] = useState(false); // gaveta com todos os módulos
  const ref = useFecharFora(aberto, () => setAberto(false));

  useEffect(() => { setAberto(false); }, [pathname]);

  const visiveis = (g) => g.modulos.filter((m) => !m.quem || m.quem.includes(usuario.perfil));
  const grupos = GRUPOS.filter((g) => visiveis(g).length);
  const meus = favoritos.map(atalhoDe).filter((m) => m && (!m.quem || m.quem.includes(usuario.perfil)));

  return (
    <div className="app">
      <div ref={ref} className="trilho-e-gaveta">
        <nav className="trilho granulado" aria-label="Menu principal">
          <Link to="/" className="trilho-marca" title="Voltar para o início" aria-label="Voltar para o início"><Logo /></Link>
          <NavLink to="/" end className="trilho-item"><IconePainel /><span>Início</span></NavLink>
          {meus.map((m) => (
            <NavLink key={m.chave} to={m.para} className="trilho-item" title={m.descricao}><m.Icone /><span>{m.nome}</span></NavLink>
          ))}
          <button type="button" className={`trilho-item trilho-todos ${aberto ? 'active' : ''}`} onClick={() => setAberto((a) => !a)} aria-expanded={!!aberto}>
            <IconeGrade /><span>Todos</span>
          </button>
        </nav>
        {aberto && (
          <aside className="gaveta" aria-label="Todos os módulos">
            <h2>Todos os módulos</h2>
            <p className="gaveta-dica">Marque a estrela para ter o atalho aqui na barra.</p>
            {[{ nome: 'Geral', modulos: [EPI] }, ...grupos].map((g) => (
              <div key={g.nome} className="gaveta-grupo">
                <div className="grupo-nome">{g.nome}</div>
                {(g.modulos === undefined ? [] : g.nome === 'Geral' ? g.modulos : visiveis(g)).map((m) => (
                  <div key={m.chave} className="gaveta-linha">
                    <NavLink to={m.chave === 'epi' ? '/epi' : `/modulo/${m.chave}`} className="gaveta-link">
                      <strong>{m.nome}</strong>
                      <span>{m.descricao}</span>
                    </NavLink>
                    <Estrela chave={m.chave} nome={m.nome} />
                  </div>
                ))}
              </div>
            ))}
          </aside>
        )}
      </div>

      <div className="area">
        <header className="cabecalho">
          {usuario.perfil === 'admin' && <Vencimentos />}
          <Conta />
        </header>
        <main className="pagina">
          <Outlet />
        </main>
        <footer className="rodape">Feito por <strong>Vinicius Casagrande</strong></footer>
      </div>
    </div>
  );
}

// Estrela de favorito: põe ou tira o módulo da barra lateral
export function Estrela({ chave, nome }) {
  const { favoritos, alternarFavorito } = useSessao();
  const marcado = favoritos.includes(chave);
  const [erro, setErro] = useState('');
  return (
    <button type="button" className={`estrela ${marcado ? 'marcada' : ''}`} aria-pressed={marcado}
      title={erro || (marcado ? 'Tirar da barra lateral' : 'Pôr na barra lateral')} aria-label={`${marcado ? 'Tirar' : 'Pôr'} ${nome} nos favoritos`}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); setErro(''); alternarFavorito(chave).catch((x) => setErro(x.message)); }}>
      {marcado ? '★' : '☆'}
    </button>
  );
}

// Botão "Vencimentos": o que vence até o próximo mês (a mesma lista do e-mail semanal), aberto num painel
function Vencimentos() {
  const { filialId } = useSessao();
  const [aberto, setAberto] = useState(false);
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const ref = useFecharFora(aberto, () => setAberto(false));

  useEffect(() => {
    let vivo = true;
    api.get('/avisos/previa').then((d) => vivo && setDados(d)).catch((e) => vivo && setErro(e.message));
    return () => { vivo = false; };
  }, []);

  let itens = (dados && dados.itens) || [];
  if (filialId) itens = itens.filter((i) => String(i.filial_id) === String(filialId));
  itens = [...itens].sort((a, c) => String(a.data).localeCompare(String(c.data)));
  const vencidos = itens.filter((i) => i.vencido).length;

  return (
    <div className="vencimentos" ref={ref}>
      <button type="button" className={`botao-vencimentos ${vencidos ? 'com-vencido' : ''}`} onClick={() => setAberto((a) => !a)} aria-expanded={aberto}>
        <IconeCalendario />
        <span>Próximos vencimentos</span>
        {dados && <span className="contador">{itens.length}</span>}
      </button>
      {aberto && (
        <div className="vencimentos-painel">
          <h2>Próximos vencimentos</h2>
          {erro && <p className="erro">{erro}</p>}
          {!erro && !dados && <p className="sutil">Carregando…</p>}
          {dados && !itens.length && <p className="sutil">Nada vencendo até o próximo mês.</p>}
          <ul>
            {itens.map((i, n) => (
              <li key={n}>
                <span className={`ponto ${i.vencido ? 'vermelho' : 'amarelo'}`} />
                <div>
                  <strong>{i.modulo}</strong>
                  <span>{i.descricao}</span>
                  <small className={i.vencido ? 'txt-vermelho' : 'sutil'}>
                    {i.vencido ? 'Venceu' : 'Vence'} em {formatarData(i.data)}{i.filial ? ` · ${i.filial}` : ''}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// Foto do usuário carregada com o token (o arquivo é protegido)
function useFoto(fotoId) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!fotoId) { setUrl(null); return undefined; }
    let vivo = true;
    let criada = null;
    api.urlObjeto(`/arquivos/${fotoId}`).then((u) => { criada = u; if (vivo) setUrl(u); else URL.revokeObjectURL(u); }).catch(() => setUrl(null));
    return () => { vivo = false; if (criada) URL.revokeObjectURL(criada); };
  }, [fotoId]);
  return url;
}

function Avatar({ usuario, foto, grande = false }) {
  return (
    <span className={`avatar ${grande ? 'grande' : ''}`}>
      {foto ? <img src={foto} alt="" /> : iniciais(usuario.nome)}
    </span>
  );
}

// Canto direito do topo: foto, nome, trocar foto e sair
function Conta() {
  const { usuario, sair, opcoes, atualizarUsuario } = useSessao();
  const [aberto, setAberto] = useState(false);
  const [msg, setMsg] = useState('');
  const ref = useFecharFora(aberto, () => setAberto(false));
  const entrada = useRef(null);
  const foto = useFoto(usuario.foto_id);
  const perfil = (opcoes && opcoes.perfis && opcoes.perfis[usuario.perfil]) || usuario.perfil;

  async function enviar(arquivo) {
    if (!arquivo) return;
    if (arquivo.size > 2 * 1024 * 1024) { setMsg('A foto pode ter no máximo 2 MB'); return; }
    setMsg('Enviando…');
    try {
      const imagem = await new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = erro; r.readAsDataURL(arquivo); });
      const r = await api.put('/auth/foto', { imagem });
      atualizarUsuario({ foto_id: r.foto_id });
      setMsg('');
    } catch (e) {
      setMsg(e.message);
    }
  }
  async function remover() {
    try {
      await api.delete('/auth/foto');
      atualizarUsuario({ foto_id: null });
    } catch (e) {
      setMsg(e.message);
    }
  }

  return (
    <div className="conta" ref={ref}>
      <button type="button" className="conta-botao" onClick={() => setAberto((a) => !a)} aria-expanded={aberto} aria-label="Minha conta">
        <span className="conta-nome">{usuario.nome}<small>{perfil}</small></span>
        <Avatar usuario={usuario} foto={foto} />
      </button>
      {aberto && (
        <div className="conta-menu">
          <button type="button" className="conta-foto" onClick={() => entrada.current.click()} title="Trocar foto">
            <Avatar usuario={usuario} foto={foto} grande />
            <span>{foto ? 'Trocar foto' : 'Pôr foto'}</span>
          </button>
          <input ref={entrada} type="file" accept="image/jpeg,image/png,image/webp" hidden
            onChange={(e) => { enviar(e.target.files[0]); e.target.value = ''; }} />
          <strong>{usuario.nome}</strong>
          <span className="sutil">{usuario.email}</span>
          <span className="chip">{perfil}</span>
          {foto && <button type="button" className="link-mini" onClick={remover}>remover foto</button>}
          {msg && <span className={msg === 'Enviando…' ? 'sutil' : 'erro'}>{msg}</span>}
          <button type="button" className="primario pequeno" onClick={sair}>Sair</button>
        </div>
      )}
    </div>
  );
}
