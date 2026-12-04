import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSessao } from '../sessao';
import { GRUPOS, ABAS, moduloPorChave } from '../modulos';
import { hojeLocal } from '../formato';
import { Moldura } from './Ilustracao';
import { IconeLocal, IconeCalendario } from './Icones';

// Qual desenho e subtítulo o painel lateral mostra em cada tela
function lateralDaRota(caminho) {
  if (caminho === '/') return { ilustracao: 'painel', subtitulo: 'Painel de conformidade' };
  if (caminho.startsWith('/epi')) return { ilustracao: 'epi', subtitulo: 'EPI (NR-6)' };
  const chave = caminho.split('/')[2];
  const m = moduloPorChave(chave);
  return { ilustracao: (m && m.ilustracao) || 'documento', subtitulo: m ? m.nome : '' };
}

const NAS_ABAS = new Set(ABAS.map((a) => a.to));

export default function Layout() {
  const { pathname } = useLocation();
  const lateral = lateralDaRota(pathname);
  return (
    <Moldura ilustracao={lateral.ilustracao} subtitulo={lateral.subtitulo}>
      <Topo />
      <main className="pagina">
        <Outlet />
      </main>
    </Moldura>
  );
}

function Topo() {
  const { usuario, sair, opcoes, filialId, setFilialId, dataBase, setDataBase } = useSessao();
  const perfil = (opcoes && opcoes.perfis && opcoes.perfis[usuario.perfil]) || usuario.perfil;
  return (
    <header className="topo">
      <div className="topo-linha">
        <label className="pilula" title="Filial">
          <IconeLocal />
          <select value={filialId} onChange={(e) => setFilialId(e.target.value)} aria-label="Filial">
            {usuario.filiais.length > 1 && <option value="">Todas as filiais</option>}
            {usuario.filiais.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
          </select>
        </label>
        <label className={`pilula ${dataBase ? 'pilula-alerta' : ''}`} title="Mostra a situação como estava no fim do dia escolhido">
          <IconeCalendario />
          <span className="pilula-rotulo">Como estava em</span>
          <input type="date" value={dataBase} max={hojeLocal()} onChange={(e) => setDataBase(e.target.value)} aria-label="Como estava em" />
        </label>
        {dataBase && <button className="link-mini" onClick={() => setDataBase('')}>voltar para hoje</button>}
        <span className="quem">{usuario.nome} <span className="sutil">· {perfil}</span></span>
        <button className="link-mini" onClick={sair}>Sair</button>
      </div>
      <nav className="abas" aria-label="Módulos">
        {ABAS.map((a) => <NavLink key={a.to} to={a.to} end={a.to === '/'}>{a.nome}</NavLink>)}
        <Mais />
      </nav>
    </header>
  );
}

// "Mais": os módulos que não cabem nas abas, por grupo
function Mais() {
  const [aberto, setAberto] = useState(false);
  const { pathname } = useLocation();
  const { usuario } = useSessao();
  const ref = useRef(null);
  const ativo = pathname.startsWith('/modulo/') && !NAS_ABAS.has(pathname);

  useEffect(() => { setAberto(false); }, [pathname]);
  useEffect(() => {
    if (!aberto) return undefined;
    const fechar = (e) => { if (ref.current && !ref.current.contains(e.target)) setAberto(false); };
    document.addEventListener('mousedown', fechar);
    return () => document.removeEventListener('mousedown', fechar);
  }, [aberto]);

  return (
    <div className="mais" ref={ref}>
      <button type="button" className={ativo ? 'active' : ''} aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>Mais ▾</button>
      {aberto && (
        <div className="mais-lista">
          {GRUPOS.map((g) => {
            const fora = g.modulos.filter((m) => !NAS_ABAS.has(`/modulo/${m.chave}`) && (!m.quem || m.quem.includes(usuario.perfil)));
            if (!fora.length) return null;
            return (
              <div key={g.nome}>
                <div className="grupo-nome">{g.nome}</div>
                {fora.map((m) => <NavLink key={m.chave} to={`/modulo/${m.chave}`}>{m.nome}</NavLink>)}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
