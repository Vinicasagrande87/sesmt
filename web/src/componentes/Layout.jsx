import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useSessao } from '../sessao';
import { GRUPOS } from '../modulos';
import { hojeLocal } from '../formato';
import {
  IconeLocal, IconeCalendario, IconePainel, IconeCapacete, IconePessoas, IconeRisco, IconeFogo, IconePrancheta, IconeEngrenagem, IconeEscudo
} from './Icones';

// Barra lateral verde: conta, painel, EPI e um item por grupo de módulos (abre a lista do grupo ao lado)
const ICONE_GRUPO = { Pessoas: IconePessoas, 'Riscos e laudos': IconeRisco, 'Emergência': IconeFogo, 'Gestão': IconePrancheta, Sistema: IconeEngrenagem };
const ROTULO_GRUPO = { 'Riscos e laudos': 'Riscos' };

// Logo da instituição: vem de VITE_LOGO_URL (configurado fora do repositório); sem ele, o escudo dourado
const LOGO = import.meta.env.VITE_LOGO_URL;
const Logo = () => (LOGO ? <img src={LOGO} alt="" /> : <IconeEscudo />);

const iniciais = (nome) => String(nome || '').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('');

export default function Layout() {
  const { usuario } = useSessao();
  const { pathname } = useLocation();
  const [aberto, setAberto] = useState(null); // nome do grupo ou 'conta'
  const ref = useRef(null);

  useEffect(() => { setAberto(null); }, [pathname]);
  useEffect(() => {
    if (!aberto) return undefined;
    const fechar = (e) => { if (ref.current && !ref.current.contains(e.target)) setAberto(null); };
    const esc = (e) => { if (e.key === 'Escape') setAberto(null); };
    document.addEventListener('mousedown', fechar);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', fechar); document.removeEventListener('keydown', esc); };
  }, [aberto]);

  const visiveis = (g) => g.modulos.filter((m) => !m.quem || m.quem.includes(usuario.perfil));
  const grupos = GRUPOS.filter((g) => visiveis(g).length);
  const chaveAtual = pathname.startsWith('/modulo/') ? pathname.split('/')[2] : null;
  const grupoAtual = chaveAtual && GRUPOS.find((g) => g.modulos.some((m) => m.chave === chaveAtual));
  const alternar = (nome) => setAberto((a) => (a === nome ? null : nome));

  return (
    <div className="app">
      <div ref={ref} className="trilho-e-gaveta">
        <nav className="trilho granulado" aria-label="Menu principal">
          <Link to="/" className="trilho-marca" title="Painel"><Logo /></Link>
          <button type="button" className={`trilho-item ${aberto === 'conta' ? 'aberto' : ''}`} onClick={() => alternar('conta')} aria-expanded={aberto === 'conta'}>
            <span className="avatar">{iniciais(usuario.nome)}</span>
            <span>Conta</span>
          </button>
          <NavLink to="/" end className="trilho-item"><IconePainel /><span>Painel</span></NavLink>
          <NavLink to="/epi" className="trilho-item"><IconeCapacete /><span>EPI</span></NavLink>
          {grupos.map((g) => {
            const Ic = ICONE_GRUPO[g.nome] || IconePrancheta;
            const ativo = grupoAtual === g || aberto === g.nome;
            return (
              <button key={g.nome} type="button" className={`trilho-item ${ativo ? 'active' : ''}`} onClick={() => alternar(g.nome)} aria-expanded={aberto === g.nome}>
                <Ic /><span>{ROTULO_GRUPO[g.nome] || g.nome}</span>
              </button>
            );
          })}
        </nav>
        {aberto === 'conta' && <GavetaConta />}
        {aberto && aberto !== 'conta' && (
          <Gaveta titulo={aberto}>
            {visiveis(GRUPOS.find((g) => g.nome === aberto)).map((m) => (
              <NavLink key={m.chave} to={`/modulo/${m.chave}`} className="gaveta-link">
                <strong>{m.nome}</strong>
                <span>{m.descricao}</span>
              </NavLink>
            ))}
          </Gaveta>
        )}
      </div>

      <div className="area">
        <Filtros />
        <main className="pagina">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function Gaveta({ titulo, children }) {
  return (
    <aside className="gaveta" aria-label={titulo}>
      <h2>{titulo}</h2>
      <div className="gaveta-lista">{children}</div>
    </aside>
  );
}

function GavetaConta() {
  const { usuario, sair, opcoes } = useSessao();
  const perfil = (opcoes && opcoes.perfis && opcoes.perfis[usuario.perfil]) || usuario.perfil;
  return (
    <Gaveta titulo="Conta">
      <div className="gaveta-conta">
        <span className="avatar grande">{iniciais(usuario.nome)}</span>
        <strong>{usuario.nome}</strong>
        <span className="sutil">{usuario.email}</span>
        <span className="chip">{perfil}</span>
        <button type="button" className="secundario" onClick={sair}>Sair</button>
      </div>
    </Gaveta>
  );
}

// Filial e "como estava em", no alto de todas as telas
function Filtros() {
  const { usuario, filialId, setFilialId, dataBase, setDataBase } = useSessao();
  return (
    <div className="filtros-topo">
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
    </div>
  );
}
