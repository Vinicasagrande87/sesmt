// EPI: última entrega de cada EPI por funcionário e a troca programada
import { useState } from 'react';
import { query } from '../api';
import { useSessao } from '../sessao';
import { formatarData, hojeLocal } from '../formato';
import { useApi, Estado, Semaforo } from '../componentes/comum';

const DIAS_AVISO = 30;

function situacao(troca, referencia) {
  const dias = Math.round((new Date(`${troca}T00:00:00`) - new Date(`${referencia}T00:00:00`)) / 86400000);
  if (dias < 0) return { cor: 'vermelho', texto: 'Vencido' };
  if (dias <= DIAS_AVISO) return { cor: 'amarelo', texto: 'Vencendo' };
  return { cor: 'verde', texto: 'Em dia' };
}

const diaMes = (d) => formatarData(d).slice(0, 5);
const soData = (v) => String(v || '').slice(0, 10);

export default function Epi() {
  const { filialId, dataBase } = useSessao();
  const [busca, setBusca] = useState('');
  const [todas, setTodas] = useState(false);
  const referencia = dataBase || hojeLocal();
  const { dados, erro, carregando } = useApi(`/entregas${query({ filial_id: filialId, ate: dataBase, pagina: 1, por_pagina: 500 })}`);

  // A lista vem da mais nova para a mais antiga: fica só a primeira de cada funcionário + EPI
  const vistas = new Set();
  const atuais = (dados || []).filter((e) => {
    const k = `${e.funcionario_id}-${e.epi_id}`;
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  }).map((e) => ({ ...e, sit: situacao(soData(e.data_proxima_troca), referencia) }));

  const termo = busca.trim().toLowerCase();
  const linhas = atuais
    .filter((e) => todas || e.sit.cor !== 'verde')
    .filter((e) => !termo || `${e.funcionario} ${e.epi} ${e.matricula || ''}`.toLowerCase().includes(termo));

  return (
    <>
      <div className="titulo-pagina">
        <div>
          <h1>EPI</h1>
          <p className="subtitulo">Entregas por QR e troca programada</p>
        </div>
      </div>
      <div className="filtros">
        <label className="caixa-marcar">
          <input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} /> Mostrar também o que está em dia
        </label>
        <input type="search" placeholder="Buscar funcionário ou EPI" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
      </div>
      <Estado carregando={carregando} erro={erro}>
        {dataBase && <p className="aviso-data">Situação como estava em {formatarData(dataBase)}</p>}
        {linhas.length === 0
          ? <p className="vazio">{todas || termo ? 'Nada encontrado.' : `Nenhuma troca vencida ou vencendo nos próximos ${DIAS_AVISO} dias.`}</p>
          : (
            <div className="tabela-rolagem">
              <table className="tabela">
                <thead>
                  <tr><th>Funcionário</th><th>EPI</th><th>Entrega</th><th>Troca</th><th>Situação</th></tr>
                </thead>
                <tbody>
                  {linhas.map((e) => (
                    <tr key={e.id}>
                      <td>{e.funcionario}</td>
                      <td>{e.epi}{e.tamanho ? ` (${e.tamanho})` : ''}</td>
                      <td title={formatarData(soData(e.data_entrega))}>{diaMes(soData(e.data_entrega))}</td>
                      <td title={formatarData(soData(e.data_proxima_troca))}>{diaMes(soData(e.data_proxima_troca))}</td>
                      <td><Semaforo cor={e.sit.cor} texto={e.sit.texto} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </Estado>
      <a className="botao primario" href="/leitor.html">+ Nova entrega (QR)</a>
    </>
  );
}
