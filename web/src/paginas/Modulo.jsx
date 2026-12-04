// Tela de um módulo: o que precisa de ação (ou tudo), com o mesmo conteúdo do relatório oficial
import { useState } from 'react';
import { useParams, Navigate } from 'react-router-dom';
import { query } from '../api';
import { useSessao } from '../sessao';
import { moduloPorChave } from '../modulos';
import { formatarCelula, formatarData } from '../formato';
import { useApi, Estado, BotoesRelatorio, Semaforo } from '../componentes/comum';

export default function Modulo() {
  const { chave } = useParams();
  const modulo = moduloPorChave(chave);
  const { filialId, dataBase } = useSessao();
  const [todas, setTodas] = useState(false);
  const [busca, setBusca] = useState('');
  const params = { filial_id: filialId, data_base: dataBase, todas: todas ? 'true' : '' };
  const { dados, erro, carregando } = useApi(modulo ? `/relatorios/${chave}/dados${query(params)}` : null);
  if (!modulo) return <Navigate to="/" replace />;

  const colSituacao = dados ? dados.colunas.findIndex((c) => c.titulo === 'Situação') : -1;
  const termo = busca.trim().toLowerCase();
  const linhas = dados ? dados.linhas.filter((l) => !termo || l.celulas.some((c) => String(c ?? '').toLowerCase().includes(termo))) : [];

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>{modulo.nome}</h1>
          <p className="subtitulo">{modulo.descricao}</p>
        </div>
        <BotoesRelatorio tipo={chave} params={params} />
      </div>
      <div className="filtros">
        <label className="caixa-marcar">
          <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Mostrar também o que está em dia
        </label>
        <input type="search" placeholder="Buscar nesta lista" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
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
