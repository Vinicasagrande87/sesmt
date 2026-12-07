import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, query } from '../api';
import { useSessao } from '../sessao';
import { GRUPOS } from '../modulos';
import { formatarData } from '../formato';
import { useApi } from '../componentes/comum';
import { atalhoDe, Estrela } from '../componentes/Layout';

// Página inicial: título, atalhos de todas as utilidades (com estrela para favoritar) e campanhas
export default function Painel() {
  const { filialId } = useSessao();
  return (
    <>
      <header className="apresentacao">
        <h1>SESMT</h1>
        <p>Saúde e segurança do trabalho num só lugar: EPI, treinamentos, exames, riscos, emergência e conformidade de todas as filiais.</p>
      </header>
      <Utilidades />
      <Campanhas filialId={filialId} />
    </>
  );
}

// Atalhos para cada utilidade do sistema, em linha abaixo do título
function Utilidades() {
  const { usuario } = useSessao();
  const itens = ['epi', ...GRUPOS.flatMap((g) => g.modulos.map((m) => m.chave))].map(atalhoDe)
    .filter((m) => m && (!m.quem || m.quem.includes(usuario.perfil)));
  return (
    <nav className="utilidades" aria-label="Utilidades">
      {itens.map((m) => (
        <div key={m.chave} className="utilidade-caixa">
          <Link to={m.para} className="utilidade" title={m.descricao}>
            <span className="utilidade-icone"><m.Icone /></span>
            <span>{m.nome}</span>
          </Link>
          <Estrela chave={m.chave} nome={m.nome} />
        </div>
      ))}
    </nav>
  );
}

// Campanhas e divulgações vigentes (cadastradas em Administração › Campanhas)
function Campanhas({ filialId }) {
  const { usuario } = useSessao();
  const { dados, recarregar } = useApi(`/campanhas/vigentes${query({ filial_id: filialId })}`);
  const lista = dados || [];
  if (!lista.length) {
    return (
      <section className="campanhas vazia">
        <p>Espaço para campanhas e divulgações</p>
        {['admin', 'gestor'].includes(usuario.perfil) && (
          <Link to="/modulo/administracao" className="link-mini">cadastrar em Administração › Campanhas</Link>
        )}
      </section>
    );
  }
  return <section className="campanhas">{lista.map((c) => <Campanha key={c.id} c={c} aoExcluir={recarregar} />)}</section>;
}

function Campanha({ c, aoExcluir }) {
  const { usuario } = useSessao();
  const [img, setImg] = useState(null);
  const [erro, setErro] = useState('');
  const podePublicar = ['admin', 'gestor'].includes(usuario.perfil);
  // "Excluir" não apaga: só inativa (PUT { ativa: false }) e o anúncio sai da home.
  async function excluir() {
    if (!window.confirm(`Excluir o anúncio "${c.titulo}"? Ele sai da página inicial e pode ser reativado depois em Administração › Campanhas.`)) return;
    setErro('');
    try {
      await api.put(`/campanhas/${c.id}`, { ativa: false });
      aoExcluir();
    } catch (e) { setErro(e.message); }
  }
  useEffect(() => {
    if (!c.imagem_id) { setImg(null); return undefined; }
    let url = null;
    let vivo = true;
    api.urlObjeto(`/arquivos/${c.imagem_id}`).then((u) => { url = u; if (vivo) setImg(u); else URL.revokeObjectURL(u); }).catch(() => {});
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [c.imagem_id]);
  return (
    <article className={`campanha granulado ${img ? 'com-imagem' : ''}`}>
      {img && <img src={img} alt="" />}
      <div className="campanha-texto">
        <strong>{c.titulo}</strong>
        {c.texto && <p>{c.texto}</p>}
        <small>{c.filial || 'Todas as filiais'}{c.fim ? ` · até ${formatarData(c.fim)}` : ''}</small>
        {podePublicar && (
          <div className="acoes-linha">
            <Link to="/modulo/administracao?aba=0" className="link-mini">Editar</Link>
            <button type="button" className="mini perigo" onClick={excluir}>Excluir</button>
          </div>
        )}
        {erro && <p className="erro">{erro}</p>}
        {c.link && <a href={c.link} target="_blank" rel="noopener noreferrer" className="campanha-link">Saiba mais</a>}
      </div>
    </article>
  );
}
