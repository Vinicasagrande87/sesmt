// Tela de um módulo: abas de pendências (relatório oficial) e de cadastros/lançamentos
import { useState } from 'react';
import { useParams, Navigate, useSearchParams, useLocation } from 'react-router-dom';
import { query } from '../api';
import { useSessao } from '../sessao';
import { moduloPorChave } from '../modulos';
import { formatarCelula, formatarData } from '../formato';
import { useApi, Estado, BotoesRelatorio, Semaforo } from '../componentes/comum';
import Cadastro from '../componentes/Cadastro';
import { Estrela } from '../componentes/Layout';
import { PAGINAS } from '../telas';
import { TrocasEpi } from './Epi';
import { Relatorios } from './Relatorios';

const COMPONENTES = { trocasEpi: TrocasEpi, relatorios: Relatorios };

export default function Modulo() {
  const { pathname } = useLocation();
  const params = useParams();
  const chave = pathname.startsWith('/epi') ? 'epi' : params.chave;
  const modulo = moduloPorChave(chave);
  const { usuario, filialId, dataBase } = useSessao();
  const [busca, setBusca] = useSearchParams();
  if (!modulo || (modulo.quem && !modulo.quem.includes(usuario.perfil))) return <Navigate to="/" replace />;

  const abas = (PAGINAS[chave] && PAGINAS[chave].abas) || [{ nome: 'Pendências', pendencias: true }];
  const indice = Math.min(Number(busca.get('aba')) || 0, abas.length - 1);
  const aba = abas[indice];

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1 className="titulo-com-estrela">{modulo.nome} <Estrela chave={chave} nome={modulo.nome} /></h1>
          <p className="subtitulo">{modulo.descricao}</p>
        </div>
        {aba.pendencias && <BotoesRelatorio tipo={chave} params={{ filial_id: filialId, data_base: dataBase }} />}
      </div>
      {abas.length > 1 && (
        <nav className="sub-abas" aria-label="Seções">
          {abas.map((a, i) => (
            <button key={a.nome} type="button" className={i === indice ? 'active' : ''} onClick={() => setBusca(i ? { aba: String(i) } : {})}>{a.nome}</button>
          ))}
        </nav>
      )}
      {aba.pendencias && <Pendencias key={chave} chave={chave} />}
      {aba.cadastro && <Cadastro key={`${chave}-${indice}`} config={aba.cadastro} />}
      {aba.componente && (() => { const C = COMPONENTES[aba.componente]; return <C />; })()}
    </>
  );
}

// O que precisa de ação no módulo, com o mesmo conteúdo do relatório oficial
function Pendencias({ chave }) {
  const { filialId, dataBase } = useSessao();
  const [todas, setTodas] = useState(false);
  const [busca, setBusca] = useState('');
  const params = { filial_id: filialId, data_base: dataBase, todas: todas ? 'true' : '' };
  const { dados, erro, carregando } = useApi(`/relatorios/${chave}/dados${query(params)}`);

  const colSituacao = dados ? dados.colunas.findIndex((c) => c.titulo === 'Situação') : -1;
  const termo = busca.trim().toLowerCase();
  const linhas = dados ? dados.linhas.filter((l) => !termo || l.celulas.some((c) => String(c ?? '').toLowerCase().includes(termo))) : [];

  return (
    <>
      <div className="filtros">
        <input type="search" placeholder="Buscar nesta lista" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
        <label className="caixa-marcar">
          <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Mostrar também o que está em dia
        </label>
      </div>
      <Estado carregando={carregando} erro={erro}>
        {dados && (
          <>
            {!dados.atual && <p className="aviso-data">Situação como estava em {formatarData(dados.data_base)}</p>}
            <div className="chips">
              {Object.entries(dados.resumo).filter(([, n]) => n !== 0).map(([nome, n]) => <span key={nome} className="chip">{nome}: <strong>{n}</strong></span>)}
            </div>
            {linhas.length === 0
              ? <p className="vazio">{todas || termo ? 'Nada encontrado.' : 'Nada pendente. Tudo em dia.'}</p>
              : (
                <div className="tabela-rolagem">
                  <table className="tabela">
                    <thead>
                      <tr>{dados.colunas.map((c) => <th key={c.titulo}>{c.titulo}</th>)}{colSituacao < 0 && <th>Situação</th>}</tr>
                    </thead>
                    <tbody>
                      {linhas.map((l, n) => (
                        <tr key={n}>
                          {l.celulas.map((c, i) => (
                            <td key={i}>{i === colSituacao ? <Semaforo cor={l.cor} texto={formatarCelula(c)} /> : formatarCelula(c, dados.colunas[i].tipo)}</td>
                          ))}
                          {colSituacao < 0 && <td><Semaforo cor={l.cor} /></td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            <p className="sutil rodape-lista">{linhas.length} {linhas.length === 1 ? 'item' : 'itens'}</p>
          </>
        )}
      </Estado>
    </>
  );
}
