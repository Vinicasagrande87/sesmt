// Relatórios: PDF/Excel de todas as áreas e por área, com código de verificação
import { useState } from 'react';
import { query } from '../api';
import { useSessao } from '../sessao';
import { formatarCelula, formatarData } from '../formato';
import { useApi, Estado, BotoesRelatorio } from '../componentes/comum';

// Um por tipo em src/relatorios/definicoes.js (RELATORIOS), menos "conformidade", que é a seção de todas as áreas
const POR_AREA = [
  { tipo: 'treinamentos', titulo: 'Treinamentos exigidos por função', descricao: 'Treinamentos exigidos por função e vencimentos' },
  { tipo: 'asos', titulo: 'ASOs (NR-7)', descricao: 'Exames ocupacionais (NR-7) e vencimentos' },
  { tipo: 'ordens_servico', titulo: 'Ordens de serviço (NR-1)', descricao: 'Ordens de serviço com ciência do funcionário (NR-1)' },
  { tipo: 'ppci', titulo: 'PPCI — prédios e equipamentos de combate a incêndio', descricao: 'Alvará, extintores e inspeções por prédio' },
  { tipo: 'ocorrencias', titulo: 'Ocorrências — CAT e investigação', descricao: 'Acidentes, CAT e investigação' },
  { tipo: 'acoes', titulo: 'Plano de ação', descricao: 'Ações atrasadas, no prazo e concluídas' },
  { tipo: 'permissoes', titulo: 'Permissões de trabalho (últimos 30 dias)', descricao: 'Permissões de trabalho dos últimos 30 dias' },
  { tipo: 'terceiros', titulo: 'Terceirizadas — documentos de SST', descricao: 'Documentos e trabalhadores das contratadas' },
  { tipo: 'cipa', titulo: 'CIPA (NR-5)', descricao: 'Mandato, reuniões e treinamento (NR-5)' },
  { tipo: 'sesmt', titulo: 'SESMT (NR-4)', descricao: 'Dimensionamento e equipe (NR-4)' },
  { tipo: 'laudos', titulo: 'Laudos — LTCAT, insalubridade e periculosidade', descricao: 'LTCAT, insalubridade (NR-15) e periculosidade (NR-16)' },
  { tipo: 'nr13', titulo: 'NR-13 — caldeiras, vasos de pressão, tubulações e tanques', descricao: 'Inspeções de caldeiras, vasos de pressão, tubulações e tanques' },
  { tipo: 'checklists', titulo: 'Inspeções configuráveis (checklists)', descricao: 'Rotinas de inspeção com checklist' },
  { tipo: 'brigada', titulo: 'Brigada de incêndio e simulados', descricao: 'Brigadistas treinados e simulados' },
  { tipo: 'produtos_quimicos', titulo: 'Produtos químicos — FDS e classificação (NR-26)', descricao: 'Produtos químicos e fichas de segurança (NR-26)' },
  { tipo: 'esocial', titulo: 'eSocial SST — S-2210, S-2220 e S-2240', descricao: 'Eventos S-2210, S-2220 e S-2240' }
];

export function Relatorios() {
  const { filialId, dataBase } = useSessao();
  const params = { filial_id: filialId, data_base: dataBase };
  const [busca, setBusca] = useState('');
  const termo = busca.trim().toLowerCase();
  const areas = POR_AREA.filter((r) => !termo || `${r.titulo} ${r.descricao}`.toLowerCase().includes(termo));

  return (
    <>
      <section>
        <h2 className="secao">Todas as áreas — Painel de conformidade</h2>
        <p className="sutil">Semáforo por filial e por módulo. O PDF sai com código de verificação, como os relatórios de cada módulo.</p>
        <Conformidade params={params} />
      </section>
      <section>
        <h2 className="secao">Relatórios por área</h2>
        <div className="filtros">
          <input type="search" placeholder="Buscar relatório" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar relatório" />
        </div>
        {areas.length === 0
          ? <p className="vazio">Nada encontrado.</p>
          : (
            <div className="tabela-rolagem">
              <table className="tabela">
                <thead><tr><th>Relatório</th><th>Descrição</th><th>Baixar</th></tr></thead>
                <tbody>
                  {areas.map((r) => (
                    <tr key={r.tipo}>
                      <td><strong>{r.titulo}</strong></td>
                      <td>{r.descricao}</td>
                      <td><BotoesRelatorio tipo={r.tipo} params={params} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </section>
    </>
  );
}

// Prévia do relatório de todas as áreas, com o mesmo conteúdo do PDF (só leitura)
function Conformidade({ params }) {
  const { dados, erro, carregando } = useApi(`/relatorios/conformidade/dados${query(params)}`);
  return (
    <>
      <BotoesRelatorio tipo="conformidade" params={params} />
      <Estado carregando={carregando} erro={erro}>
        {dados && (
          <>
            {!dados.atual && <p className="aviso-data">Situação como estava em {formatarData(dados.data_base)}</p>}
            <div className="chips">
              {Object.entries(dados.resumo).filter(([, n]) => n !== 0).map(([nome, n]) => <span key={nome} className="chip">{nome}: <strong>{n}</strong></span>)}
            </div>
            {dados.linhas.length === 0
              ? <p className="vazio">Nada para mostrar.</p>
              : (
                <div className="tabela-rolagem">
                  <table className="tabela">
                    <thead><tr>{dados.colunas.map((c) => <th key={c.titulo}>{c.titulo}</th>)}</tr></thead>
                    <tbody>
                      {dados.linhas.map((l, n) => (
                        <tr key={n}>
                          {l.celulas.map((c, i) => <td key={i}>{formatarCelula(c, dados.colunas[i].tipo)}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            <p className="sutil rodape-lista">{dados.linhas.length} {dados.linhas.length === 1 ? 'linha' : 'linhas'}</p>
          </>
        )}
      </Estado>
    </>
  );
}
