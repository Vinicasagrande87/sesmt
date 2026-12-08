// Relatórios: PDF/Excel de todas as áreas e por área, com código de verificação.
// Filtros no topo: filial (para quem enxerga mais de uma), "como estava em" uma data, tema e período De/Até.
// Filial e data ficam na sessão (filialId e dataBase) e valem também para as pendências dos módulos.
import { useState } from 'react';
import { query } from '../api';
import { useSessao } from '../sessao';
import { formatarCelula, formatarData } from '../formato';
import { useApi, Estado, BotoesRelatorio } from '../componentes/comum';

// Hoje no fuso do navegador (AAAA-MM-DD): limite do campo "como estava em"
const hojeLocal = () => new Date().toLocaleDateString('en-CA');

// Um por tipo em src/relatorios/definicoes.js (RELATORIOS), menos "conformidade", que é a seção de todas as áreas
const POR_AREA = [
  { tipo: 'treinamentos', titulo: 'Treinamentos exigidos por função', descricao: 'Treinamentos exigidos por função e vencimentos' },
  { tipo: 'asos', titulo: 'ASOs (NR-7)', descricao: 'Exames ocupacionais (NR-7) e vencimentos' },
  { tipo: 'ordens_servico', titulo: 'Ordens de serviço (NR-1)', descricao: 'Ordens de serviço com ciência do funcionário (NR-1)' },
  { tipo: 'ppci', titulo: 'PPCI — prédios e equipamentos de combate a incêndio', descricao: 'Alvará, extintores e inspeções por prédio' },
  { tipo: 'ocorrencias', titulo: 'Ocorrências — CAT e investigação', descricao: 'Acidentes, CAT e investigação' },
  { tipo: 'acoes', titulo: 'Plano de ação', descricao: 'Ações atrasadas, no prazo e concluídas' },
  { tipo: 'terceiros', titulo: 'Terceirizadas — documentos de SST', descricao: 'Documentos e trabalhadores das contratadas' },
  { tipo: 'cipa', titulo: 'CIPA (NR-5)', descricao: 'Mandato, reuniões e treinamento (NR-5)' },
  { tipo: 'sesmt', titulo: 'SESMT (NR-4)', descricao: 'Dimensionamento e equipe (NR-4)' },
  { tipo: 'laudos', titulo: 'Laudos — LTCAT, insalubridade e periculosidade', descricao: 'LTCAT, insalubridade (NR-15) e periculosidade (NR-16)' },
  { tipo: 'checklists', titulo: 'Inspeções configuráveis (checklists)', descricao: 'Rotinas de inspeção com checklist' },
  { tipo: 'brigada', titulo: 'Brigada de incêndio e simulados', descricao: 'Brigadistas treinados e simulados' },
  { tipo: 'produtos_quimicos', titulo: 'Produtos químicos — FDS e classificação (NR-26)', descricao: 'Produtos químicos e fichas de segurança (NR-26)' },
  { tipo: 'esocial', titulo: 'eSocial SST — S-2210, S-2220 e S-2240', descricao: 'Eventos S-2210, S-2220 e S-2240' }
];

const TEMAS = [
  { tipo: 'todos', titulo: 'Todos os temas' },
  { tipo: 'conformidade', titulo: 'Todas as áreas (conformidade)' },
  ...POR_AREA
];

export function Relatorios() {
  const { usuario, filialId, setFilialId, dataBase, setDataBase } = useSessao();
  const filiais = (usuario && usuario.filiais) || [];
  const params = { filial_id: filialId, data_base: dataBase };
  const [busca, setBusca] = useState('');
  const [tema, setTema] = useState('todos');
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const periodoPreenchido = Boolean(dataInicio || dataFim);
  const periodoValido = (!dataInicio && !dataFim) || (dataInicio && dataFim && dataInicio <= dataFim);
  // O período só vai para a API quando as duas datas estão preenchidas e válidas;
  // sem período, vale o comportamento atual. O fim pode ser futuro.
  const paramsPeriodo = periodoValido && dataInicio ? { ...params, data_inicio: dataInicio, data_fim: dataFim } : params;
  const termo = busca.trim().toLowerCase();
  const areas = POR_AREA.filter((r) => (tema === 'todos' || r.tipo === tema) && (!termo || `${r.titulo} ${r.descricao}`.toLowerCase().includes(termo)));
  const mostrarConformidade = tema === 'todos' || tema === 'conformidade';

  return (
    <>
      <section>
        <div className="filtros">
          {filiais.length > 1 && (
            <label className="campo">Filial
              <select value={filialId} onChange={(e) => setFilialId(e.target.value)} aria-label="Filial">
                <option value="">Todas as filiais</option>
                {filiais.map((f) => <option key={f.id} value={String(f.id)}>{f.nome}</option>)}
              </select>
            </label>
          )}
          <label className="campo">Como estava em
            <input type="date" value={dataBase} max={hojeLocal()} onChange={(e) => setDataBase(e.target.value)} aria-label="Como estava em" />
          </label>
          {dataBase && <button type="button" className="link-mini" onClick={() => setDataBase('')}>voltar para hoje</button>}
          <label className="campo">Tema
            <select value={tema} onChange={(e) => setTema(e.target.value)} aria-label="Tema do relatório">
              {TEMAS.map((t) => <option key={t.tipo} value={t.tipo}>{t.titulo}</option>)}
            </select>
          </label>
          <label className="campo">De
            <input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} aria-label="De" />
          </label>
          <label className="campo">Até
            <input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} aria-label="Até" />
          </label>
          <input type="search" placeholder="Buscar relatório" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar relatório" />
        </div>
        <p className="sutil">O período filtra pela data de realização do item — treinamentos pela realização, ASOs pelo exame, ocorrências pela data da ocorrência, e assim por diante. Sem período, vale o comportamento atual.</p>
        {dataBase && <p className="aviso-data">Situação como estava em {formatarData(dataBase)}: o que foi lançado depois não entra.</p>}
        {periodoPreenchido && !periodoValido && <p className="erro" role="alert">Informe as duas datas, com De até Até.</p>}
      </section>
      {mostrarConformidade && (
        <section>
          <h2 className="secao">Todas as áreas — Painel de conformidade</h2>
          <p className="sutil">Semáforo por filial e por módulo. O PDF sai com código de verificação, como os relatórios de cada módulo.</p>
          {periodoPreenchido && <p className="sutil">O painel de conformidade é um retrato na data-base e não usa o período.</p>}
          <Conformidade params={params} />
        </section>
      )}
      {tema !== 'conformidade' && (
        <section>
          <h2 className="secao">Relatórios por área</h2>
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
                        <td><BotoesRelatorio tipo={r.tipo} params={paramsPeriodo} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </section>
      )}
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
