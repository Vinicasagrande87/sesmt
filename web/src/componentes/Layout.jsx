import { NavLink, Outlet } from 'react-router-dom';
import { useSessao } from '../sessao';
import { GRUPOS } from '../modulos';
import { hojeLocal } from '../formato';

export default function Layout() {
  const { usuario, sair, opcoes, filialId, setFilialId, dataBase, setDataBase } = useSessao();
  const perfil = (opcoes && opcoes.perfis && opcoes.perfis[usuario.perfil]) || usuario.perfil;

  return (
    <div className="app">
      <aside className="menu">
        <div className="marca">SESMT</div>
        <nav>
          <NavLink to="/" end>Painel de conformidade</NavLink>
          {GRUPOS.map((g) => (
            <div key={g.nome} className="grupo">
              <div className="grupo-nome">{g.nome}</div>
              {g.modulos.map((m) => <NavLink key={m.chave} to={`/modulo/${m.chave}`}>{m.nome}</NavLink>)}
            </div>
          ))}
        </nav>
      </aside>
      <div className="conteudo">
        <header className="topo">
          <label className="campo-topo">
            Filial
            <select value={filialId} onChange={(e) => setFilialId(e.target.value)}>
              {usuario.filiais.length > 1 && <option value="">Todas as filiais</option>}
              {usuario.filiais.map((f) => <option key={f.id} value={f.id}>{f.nome}</option>)}
            </select>
          </label>
          <label className="campo-topo" title="Mostra a situação como estava no fim do dia escolhido">
            Como estava em
            <input type="date" value={dataBase} max={hojeLocal()} onChange={(e) => setDataBase(e.target.value)} />
          </label>
          {dataBase && <button className="link" onClick={() => setDataBase('')}>voltar para hoje</button>}
          <div className="usuario">
            <span>{usuario.nome}</span>
            <span className="sutil">{perfil}</span>
            <button className="link" onClick={sair}>Sair</button>
          </div>
        </header>
        <main className="pagina">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
