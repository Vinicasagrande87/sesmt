import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, query } from '../api';
import { useSessao } from '../sessao';
import { GRUPOS, MODULOS } from '../modulos';
import { formatarData } from '../formato';
import { useApi, Semaforo, Estado, BotoesRelatorio } from '../componentes/comum';
import Ilustracao from '../componentes/Ilustracao';
import { IconeLista, IconeDownload } from '../componentes/Icones';

const COM_RELATORIO = MODULOS.filter((m) => !m.semRelatorio);
const GRUPO_DO = Object.fromEntries(GRUPOS.flatMap((gr) => gr.modulos.map((m) => [m.chave, gr.nome])));
const pct = (p) => (p === null || p === undefined ? '—' : `${String(p).replace('.', ',')}%`);

// Frase curta do cartão: o mais grave primeiro
function detalhe(b) {
  if (!b.total) return 'sem dados';
  if (b.vermelho) return `${b.vermelho} ${b.vermelho === 1 ? 'crítico' : 'críticos'}`;
  if (b.amarelo) return `${b.amarelo} em atenção`;
  return `${b.em_dia} de ${b.total} em dia`;
}

export default function Painel() {
  const { filialId, dataBase, usuario } = useSessao();
  const params = { filial_id: filialId, data_base: dataBase };
  const { dados, erro, carregando } = useApi(`/painel/conformidade${query(params)}`);
  const filial = usuario.filiais.find((f) => String(f.id) === String(filialId));

  return (
    <div className="painel-com-lado">
      <div className="painel-principal">
        <div className="titulo-pagina">
          <div>
            <h1>Painel de controle</h1>
            <p className="subtitulo">Situação de cada módulo {filial ? `na ${filial.nome}` : 'em todas as filiais'}</p>
          </div>
          <BotoesRelatorio tipo="conformidade" params={params} />
        </div>
        <Estado carregando={carregando} erro={erro}>
          {dados && <ConteudoPainel dados={dados} params={params} />}
        </Estado>
      </div>
      {usuario.perfil === 'admin' && <Vencimentos filialId={filialId} />}
    </div>
  );
}

function ConteudoPainel({ dados, params }) {
  const g = dados.geral;
  return (
    <>
      {!dados.atual && <p className="aviso-data">Situação como estava em {formatarData(dados.data_base)}</p>}
      <section className="resumo-geral">
        <div><strong>{pct(g.percentual)}</strong><span>em dia</span></div>
        <div><strong>{g.total}</strong><span>verificados</span></div>
        <div><strong className="txt-amarelo">{g.amarelo}</strong><span>em atenção</span></div>
        <div><strong className="txt-vermelho">{g.vermelho}</strong><span>críticos</span></div>
      </section>

      <section className="cartoes">
        {MODULOS.filter((m) => g.modulos[m.chave]).map((m) => <Cartao key={m.chave} modulo={m} b={g.modulos[m.chave]} params={params} />)}
      </section>

      {dados.filiais.length > 1 && (
        <section>
          <h2>Por filial</h2>
          <div className="tabela-rolagem">
            <table className="tabela matriz">
              <thead>
                <tr><th>Filial</th><th>Geral</th>{COM_RELATORIO.map((m) => <th key={m.chave}>{m.nome}</th>)}</tr>
              </thead>
              <tbody>
                {dados.filiais.map((f) => (
                  <tr key={f.filial_id}>
                    <td>{f.filial}</td>
                    <td><Semaforo cor={f.cor} texto={pct(f.percentual)} /></td>
                    {COM_RELATORIO.map((m) => {
                      const b = f.modulos[m.chave];
                      return <td key={m.chave}>{b && b.total ? <Semaforo cor={b.cor} texto={pct(b.percentual)} /> : '—'}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

// Cartão do módulo: faixa verde com o desenho dourado, nome na cor da situação e atalhos embaixo
function Cartao({ modulo: m, b, params }) {
  const [msg, setMsg] = useState('');
  const problemas = (b.vermelho || 0) + (b.amarelo || 0);
  const para = `/modulo/${m.chave}`;
  async function baixar() {
    setMsg('Gerando…');
    try {
      const r = await api.baixar(`/relatorios/${m.chave}${query({ ...params, formato: 'pdf' })}`, `relatorio-${m.chave}.pdf`);
      setMsg(r.codigo ? `Código ${r.codigo}` : '');
    } catch (e) {
      setMsg(e.message);
    }
  }
  return (
    <article className="cartao-modulo">
      <Link to={para} className="cartao-faixa granulado" tabIndex={-1} aria-hidden="true">
        <Ilustracao tipo={m.ilustracao || 'documento'} />
        <span className="cartao-grupo">{GRUPO_DO[m.chave]}</span>
        <span className={`cartao-bolha ${b.cor}`}>{problemas || '✓'}</span>
      </Link>
      <div className="cartao-corpo">
        <Link to={para} className={`cartao-titulo ${b.cor}`}>{m.nome}</Link>
        <span className="cartao-linha">{detalhe(b)}</span>
        <span className="cartao-linha sutil">{b.total ? `${pct(b.percentual)} em dia · ${b.total} verificados` : m.descricao}</span>
        <div className="cartao-atalhos">
          <Link to={para} title="Ver pendências" aria-label={`Ver pendências de ${m.nome}`}><IconeLista /></Link>
          {!m.semRelatorio && (
            <button type="button" onClick={baixar} title="Baixar relatório em PDF" aria-label={`Baixar relatório de ${m.nome} em PDF`}><IconeDownload /></button>
          )}
          {msg && <span className="sutil">{msg}</span>}
        </div>
      </div>
    </article>
  );
}

// Lista à direita: o que vence até o próximo mês (a mesma lista do e-mail semanal)
function Vencimentos({ filialId }) {
  const { dados, erro, carregando } = useApi('/avisos/previa');
  const [todos, setTodos] = useState(false);
  let itens = (dados && dados.itens) || [];
  if (filialId) itens = itens.filter((i) => String(i.filial_id) === String(filialId));
  itens = [...itens].sort((a, c) => String(a.data).localeCompare(String(c.data)));
  const mostrar = todos ? itens : itens.slice(0, 12);
  return (
    <aside className="lado-tarefas">
      <h2>Próximos vencimentos</h2>
      <Estado carregando={carregando} erro={erro}>
        {!itens.length ? <p className="sutil">Nada vencendo até o próximo mês.</p> : (
          <ul>
            {mostrar.map((i, n) => (
              <li key={n}>
                <span className={`ponto ${i.vencido ? 'vermelho' : 'amarelo'}`} />
                <div>
                  <strong>{i.modulo}</strong>
                  <span>{i.descricao}</span>
                  <small className={i.vencido ? 'txt-vermelho' : 'sutil'}>
                    {i.vencido ? 'Venceu' : 'Vence'} em {formatarData(i.data)}{i.filial ? ` · ${i.filial}` : ''}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        )}
        {itens.length > 12 && (
          <button type="button" className="link-mini" onClick={() => setTodos((t) => !t)}>{todos ? 'mostrar menos' : `ver todos (${itens.length})`}</button>
        )}
      </Estado>
    </aside>
  );
}
