// Tela de cadastro montada por configuração: lista com busca, "novo", editar, ações por linha e detalhe.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, query } from '../api';
import { useSessao } from '../sessao';
import { formatarData } from '../formato';
import { useApi, Estado, Semaforo } from './comum';
import Formulario, { resolverOpcoes, DetalheErro } from './Formulario';

export const pode = (usuario, quem) => !quem || quem.includes(usuario.perfil);

export function Modal({ titulo, aoFechar, children, largo }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') aoFechar(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [aoFechar]);
  return (
    <div className="modal-fundo" onMouseDown={(e) => { if (e.target === e.currentTarget) aoFechar(); }}>
      <div className={`modal ${largo ? 'modal-largo' : ''}`} role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="modal-topo">
          <h2>{titulo}</h2>
          <button className="link-mini" onClick={aoFechar} aria-label="Fechar">fechar ✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// Valor de uma célula conforme o tipo da coluna
export function Celula({ coluna, linha, ctx }) {
  const v = coluna.valor ? coluna.valor(linha, ctx) : linha[coluna.campo];
  if (coluna.cor) {
    const cor = coluna.cor(linha, ctx);
    return v === null || v === undefined || v === '' ? null : <Semaforo cor={cor} texto={String(v)} />;
  }
  if (v === null || v === undefined || v === '') return '—';
  switch (coluna.tipo) {
    case 'data': return formatarData(String(v).slice(0, 10));
    case 'datahora': return new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    case 'opcao': {
      const o = resolverOpcoes(ctx.opcoes, coluna.opcoes).find((x) => String(x.valor) === String(v));
      return o ? o.rotulo : String(v);
    }
    case 'simnao': return v ? 'Sim' : 'Não';
    case 'moeda': return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    case 'lista': return Array.isArray(v) ? v.join(', ') : String(v);
    default: return typeof v === 'object' ? JSON.stringify(v) : String(v);
  }
}

function textoBusca(colunas, linha, ctx) {
  return colunas.map((c) => {
    const v = c.valor ? c.valor(linha, ctx) : linha[c.campo];
    return v === null || v === undefined ? '' : String(v);
  }).join(' ').toLowerCase();
}

// Executa uma ação: formulário (com dados carregados antes, se precisar), confirmação, download ou link
function useExecutor(ctx, aoMudar) {
  const [aberta, setAberta] = useState(null); // { acao, linha, detalhe }
  const [erro, setErro] = useState(null);

  async function executar(acao, linha) {
    setErro(null);
    try {
      if (acao.baixar) { const d = acao.carregar ? await api.get(acao.carregar(linha, ctx)) : null; await api.baixar(acao.baixar(linha, ctx, d), acao.nomeArquivo || 'arquivo'); return; }
      if (acao.link) { window.open(acao.link(linha, ctx), '_blank', 'noopener'); return; }
      if (!acao.campos) {
        if (acao.confirmar && !window.confirm(typeof acao.confirmar === 'function' ? acao.confirmar(linha) : acao.confirmar)) return;
        await api[(acao.metodo || 'POST').toLowerCase()](acao.rota(linha, ctx), acao.corpo ? acao.corpo(linha, ctx) : {});
        aoMudar();
        return;
      }
      const detalhe = acao.carregar ? await api.get(acao.carregar(linha, ctx)) : null;
      setAberta({ acao, linha, detalhe });
    } catch (e) {
      setErro(e);
    }
  }

  const modal = aberta && (
    <Modal titulo={aberta.acao.titulo ? aberta.acao.titulo(aberta.linha) : aberta.acao.rotulo} aoFechar={() => setAberta(null)} largo={aberta.acao.largo}>
      {aberta.acao.explicacao && <p className="sutil">{aberta.acao.explicacao}</p>}
      <Formulario
        campos={typeof aberta.acao.campos === 'function' ? aberta.acao.campos(aberta.linha, aberta.detalhe, ctx) : aberta.acao.campos}
        inicial={aberta.acao.inicial ? aberta.acao.inicial(aberta.linha, aberta.detalhe, ctx) : {}}
        rotuloEnviar={aberta.acao.rotuloEnviar || 'Confirmar'}
        enviar={(corpo, valores) => {
          const final = aberta.acao.transformar ? aberta.acao.transformar(corpo, valores, aberta.linha, aberta.detalhe, ctx) : corpo;
          return api[(aberta.acao.metodo || 'POST').toLowerCase()](aberta.acao.rota(aberta.linha, ctx, aberta.detalhe), final);
        }}
        aoConcluir={(r) => { setAberta(null); aoMudar(r); }}
        aoCancelar={() => setAberta(null)}
      />
    </Modal>
  );
  return { executar, modal, erro };
}

function BotoesAcoes({ acoes, linha, ctx, executar }) {
  const visiveis = (acoes || []).filter((a) => pode(ctx.usuario, a.quem) && (!a.mostrar || a.mostrar(linha, ctx)));
  if (!visiveis.length) return null;
  return (
    <span className="acoes-linha">
      {visiveis.map((a) => (
        <button key={a.rotulo} type="button" className={`mini ${a.perigo ? 'perigo' : ''}`} onClick={(e) => { e.stopPropagation(); executar(a, linha); }}>{a.rotulo}</button>
      ))}
    </span>
  );
}

const rotuloCampo = (k) => k.replace(/_id$/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const OCULTOS = /^(id|.*_id|hash.*|sha256|senha_hash|qr_token|token|criado_por|registrado_por|created_at|updated_at|sequencia|arquivo_id)$/;

function Valor({ v }) {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatarData(v);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
  if (Array.isArray(v)) return v.every((x) => typeof x !== 'object') ? v.join(', ') : `${v.length} itens`;
  if (typeof v === 'object') return Object.entries(v).filter(([, x]) => x !== null && typeof x !== 'object').map(([k, x]) => `${rotuloCampo(k)}: ${typeof x === 'boolean' ? (x ? 'Sim' : 'Não') : x}`).join(' · ') || '—';
  return String(v);
}

// Detalhe genérico: campos simples em grade e listas em tabelas (com ações por item)
export function Detalhe({ dados, config = {}, ctx, executar }) {
  const simples = Object.entries(dados).filter(([k, v]) => !OCULTOS.test(k) && !(Array.isArray(v) && v.some((x) => x && typeof x === 'object')));
  const listas = Object.entries(dados).filter(([, v]) => Array.isArray(v) && v.some((x) => x && typeof x === 'object'));
  return (
    <div className="detalhe">
      <dl className="detalhe-campos">
        {simples.map(([k, v]) => (
          <div key={k}><dt>{rotuloCampo(k)}</dt><dd><Valor v={v} /></dd></div>
        ))}
      </dl>
      {listas.map(([k, lista]) => {
        const sub = (config.sub && config.sub[k]) || {};
        const chaves = sub.colunas || [...new Set(lista.flatMap((x) => Object.keys(x)))].filter((c) => !OCULTOS.test(c) && lista.some((x) => x[c] !== null && typeof x[c] !== 'object')).slice(0, 8);
        return (
          <section key={k}>
            <h3 className="secao">{sub.titulo || rotuloCampo(k)} <span className="sutil">({lista.length})</span></h3>
            <div className="tabela-rolagem">
              <table className="tabela">
                <thead><tr>{chaves.map((c) => <th key={c}>{rotuloCampo(c)}</th>)}{sub.acoes && <th />}</tr></thead>
                <tbody>
                  {lista.map((item, i) => (
                    <tr key={item.id || i}>
                      {chaves.map((c) => <td key={c}><Valor v={item[c]} /></td>)}
                      {sub.acoes && <td><BotoesAcoes acoes={sub.acoes} linha={{ ...item, _pai: dados }} ctx={ctx} executar={executar} /></td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}

function JanelaDetalhe({ config, linha, ctx, aoFechar, aoMudar }) {
  const rota = config.detalhe.rota ? config.detalhe.rota(linha, ctx) : null;
  const { dados, erro, carregando, recarregar } = useApi(rota);
  const mudou = () => { recarregar(); aoMudar(); };
  const { executar, modal, erro: erroAcao } = useExecutor(ctx, mudou);
  const conteudo = rota ? (Array.isArray(dados) ? { itens: dados } : dados) : linha;
  return (
    <Modal titulo={config.detalhe.titulo ? config.detalhe.titulo(linha) : 'Detalhes'} aoFechar={aoFechar} largo>
      <Estado carregando={rota && carregando} erro={erro}>
        {conteudo && (
          <>
            <div className="botoes-detalhe"><BotoesAcoes acoes={[...(config.detalhe.acoes || []), ...(config.acoes || [])]} linha={conteudo} ctx={ctx} executar={executar} /></div>
            {erroAcao && <DetalheErro erro={erroAcao} />}
            {config.detalhe.componente ? config.detalhe.componente({ dados: conteudo, ctx }) : <Detalhe dados={conteudo} config={config.detalhe} ctx={ctx} executar={executar} />}
          </>
        )}
      </Estado>
      {modal}
    </Modal>
  );
}

export default function Cadastro({ config }) {
  const sessao = useSessao();
  const { filialId, opcoes, usuario, dataBase } = sessao;
  const ctx = { filialId, opcoes, usuario, dataBase };
  const [busca, setBusca] = useState('');
  const [filtros, setFiltros] = useState(() => Object.fromEntries((config.filtros || []).map((f) => [f.nome, f.padrao ?? ''])));
  const [parametros, setParametros] = useSearchParams();
  // Atalho da home (?novo=1): abre o formulário de "novo" ao chegar na tela, sem reinventá-lo.
  // A permissão é a mesma do botão "+ Novo" (config.novo.quem); o backend continua exigindo admin.
  const [novo, setNovo] = useState(() => Boolean(config.novo && pode(usuario, config.novo.quem) && parametros.get('novo') === '1'));

  // Consome ?novo=1 uma única vez, para não reabrir o formulário ao trocar de aba ou voltar à tela.
  useEffect(() => {
    if (parametros.get('novo') === '1') {
      const proximos = new URLSearchParams(parametros);
      proximos.delete('novo');
      setParametros(proximos, { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [editando, setEditando] = useState(null);
  const [aberto, setAberto] = useState(null);

  const params = { ...(config.lista.params ? config.lista.params(ctx) : {}), ...filtros };
  if (config.lista.porFilial !== false && filialId) params.filial_id = filialId;
  if (config.lista.paginada) Object.assign(params, { pagina: 1, por_pagina: 500 });
  const precisa = config.lista.exige && !config.lista.exige.every((k) => params[k]);
  const { dados, erro, carregando, recarregar } = useApi(precisa ? null : config.lista.rota + query(params));
  const { executar, modal, erro: erroAcao } = useExecutor(ctx, recarregar);

  const todas = dados ? (config.lista.extrair ? config.lista.extrair(dados) : dados) : [];
  const termo = busca.trim().toLowerCase();
  const linhas = termo ? todas.filter((l) => textoBusca(config.colunas, l, ctx).includes(termo)) : todas;
  const temAcoes = (config.acoes || []).length || config.editar;

  return (
    <>
      <div className="filtros">
        <input type="search" placeholder={`Buscar em ${config.titulo.toLowerCase()}`} value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
        {(config.filtros || []).map((f) => (
          <label key={f.nome} className="caixa-marcar">
            {f.tipo === 'texto'
              ? <input type="search" placeholder={f.rotulo} value={filtros[f.nome]} onChange={(e) => setFiltros({ ...filtros, [f.nome]: e.target.value })} aria-label={f.rotulo} />
              : f.tipo === 'checkbox'
              ? <><input type="checkbox" checked={filtros[f.nome] === f.valor} onChange={(e) => setFiltros({ ...filtros, [f.nome]: e.target.checked ? f.valor : '' })} /> {f.rotulo}</>
              : (
                <select value={filtros[f.nome]} onChange={(e) => setFiltros({ ...filtros, [f.nome]: e.target.value })} aria-label={f.rotulo}>
                  <option value="">{f.rotulo}: todos</option>
                  {resolverOpcoes(opcoes, f.opcoes).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
                </select>
              )}
          </label>
        ))}
        <span className="espaco" />
        {(config.extras || []).filter((x) => pode(usuario, x.quem)).map((x) => (
          <button key={x.rotulo} className="secundario" onClick={() => executar(x, {})}>{x.rotulo}</button>
        ))}
        {config.novo && pode(usuario, config.novo.quem) && (
          <button className="primario pequeno" onClick={() => setNovo(true)}>+ {config.novo.rotulo || 'Novo'}</button>
        )}
      </div>
      {erroAcao && <DetalheErro erro={erroAcao} />}
      {precisa && <p className="vazio">{config.lista.mensagemExige || 'Escolha os filtros acima.'}</p>}
      {!precisa && (
        <Estado carregando={carregando && !dados} erro={erro}>
          {linhas.length === 0
            ? <p className="vazio">{termo ? 'Nada encontrado.' : config.vazio || 'Nenhum registro ainda.'}</p>
            : (
              <div className="tabela-rolagem">
                <table className="tabela">
                  <thead>
                    <tr>{config.colunas.map((c) => <th key={c.titulo}>{c.titulo}</th>)}{temAcoes && <th />}</tr>
                  </thead>
                  <tbody>
                    {linhas.map((l, i) => (
                      <tr key={l.id ?? i} className={config.detalhe ? 'clicavel' : ''} onClick={config.detalhe ? () => setAberto(l) : undefined}>
                        {config.colunas.map((c) => <td key={c.titulo}><Celula coluna={c} linha={l} ctx={ctx} /></td>)}
                        {temAcoes && (
                          <td className="col-acoes">
                            {config.editar && pode(usuario, config.editar.quem) && (!config.editar.mostrar || config.editar.mostrar(l)) && (
                              <button type="button" className="mini" onClick={(e) => { e.stopPropagation(); setEditando(l); }}>Editar</button>
                            )}
                            <BotoesAcoes acoes={(config.acoes || []).filter((a) => !a.soNoDetalhe)} linha={l} ctx={ctx} executar={executar} />
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          {dados && <p className="sutil rodape-lista">{linhas.length} {linhas.length === 1 ? 'registro' : 'registros'}{config.rodape ? ` · ${config.rodape}` : ''}</p>}
        </Estado>
      )}

      {novo && (
        <Modal titulo={config.novo.titulo || `${config.novo.rotulo || 'Novo'}`} aoFechar={() => setNovo(false)} largo={config.novo.largo}>
          {config.novo.explicacao && <p className="sutil">{config.novo.explicacao}</p>}
          <Formulario
            campos={typeof config.novo.campos === 'function' ? config.novo.campos(ctx) : config.novo.campos}
            inicial={config.novo.inicial ? config.novo.inicial(ctx) : {}}
            extra={config.novo.extra}
            enviar={(corpo, valores) => api[(config.novo.metodo || 'POST').toLowerCase()](!config.novo.rota ? config.lista.rota : typeof config.novo.rota === 'function' ? config.novo.rota(valores, ctx) : config.novo.rota,
              config.novo.transformar ? config.novo.transformar(corpo, valores, ctx) : corpo)}
            aoConcluir={(r) => { setNovo(false); recarregar(); if (config.novo.depois) config.novo.depois(r); }}
            aoCancelar={() => setNovo(false)}
          />
        </Modal>
      )}
      {editando && (
        <Modal titulo={`Editar ${config.editar.nome ? config.editar.nome(editando) : ''}`} aoFechar={() => setEditando(null)} largo={config.editar.largo}>
          <Formulario
            campos={config.editar.campos}
            inicial={config.editar.inicial ? config.editar.inicial(editando) : editando}
            enviar={(corpo, valores) => api[(config.editar.metodo || 'PUT').toLowerCase()](config.editar.rota ? config.editar.rota(editando) : `${config.lista.rota}/${editando.id}`, config.editar.transformar ? config.editar.transformar(corpo, valores, editando) : corpo)}
            aoConcluir={() => { setEditando(null); recarregar(); }}
            aoCancelar={() => setEditando(null)}
          />
        </Modal>
      )}
      {aberto && <JanelaDetalhe config={config} linha={aberto} ctx={ctx} aoFechar={() => setAberto(null)} aoMudar={recarregar} />}
      {modal}
    </>
  );
}
