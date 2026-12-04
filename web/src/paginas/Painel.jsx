import { Link } from 'react-router-dom';
import { query } from '../api';
import { useSessao } from '../sessao';
import { MODULOS } from '../modulos';
import { formatarData } from '../formato';
import { useApi, Semaforo, Estado, BotoesRelatorio } from '../componentes/comum';

const pct = (p) => (p === null || p === undefined ? '—' : `${String(p).replace('.', ',')}%`);

export default function Painel() {
  const { filialId, dataBase } = useSessao();
  const params = { filial_id: filialId, data_base: dataBase };
  const { dados, erro, carregando } = useApi(`/painel/conformidade${query(params)}`);

  return (
    <>
      <div className="titulo-pagina">
        <h1>Painel de conformidade</h1>
        <BotoesRelatorio tipo="conformidade" params={params} />
      </div>
      <Estado carregando={carregando} erro={erro}>
        {dados && <ConteudoPainel dados={dados} />}
      </Estado>
    </>
  );
}

function ConteudoPainel({ dados }) {
  const g = dados.geral;
  return (
    <>
      {!dados.atual && <p className="aviso-data">Situação como estava em {formatarData(dados.data_base)}</p>}
      <section className="resumo-geral">
        <Semaforo cor={g.cor} />
        <div><strong>{pct(g.percentual)}</strong><span className="sutil">em dia</span></div>
        <div><strong>{g.total}</strong><span className="sutil">verificados</span></div>
        <div><strong className="txt-amarelo">{g.amarelo}</strong><span className="sutil">atenção</span></div>
        <div><strong className="txt-vermelho">{g.vermelho}</strong><span className="sutil">críticos</span></div>
      </section>

      <section className="cartoes">
        {MODULOS.filter((m) => g.modulos[m.chave]).map((m) => {
          const b = g.modulos[m.chave];
          return (
            <Link key={m.chave} to={`/modulo/${m.chave}`} className={`cartao borda-${b.cor}`}>
              <div className="cartao-topo">
                <span className="cartao-nome">{m.nome}</span>
                <Semaforo cor={b.cor} texto={pct(b.percentual)} />
              </div>
              <div className="cartao-numeros">
                <span>{b.total} verificados</span>
                {b.amarelo > 0 && <span className="txt-amarelo">{b.amarelo} atenção</span>}
                {b.vermelho > 0 && <span className="txt-vermelho">{b.vermelho} críticos</span>}
              </div>
            </Link>
          );
        })}
      </section>

      {dados.filiais.length > 1 && (
        <section>
          <h2>Por filial</h2>
          <div className="tabela-rolagem">
            <table className="tabela matriz">
              <thead>
                <tr><th>Filial</th><th>Geral</th>{MODULOS.map((m) => <th key={m.chave} title={m.nome}>{m.nome}</th>)}</tr>
              </thead>
              <tbody>
                {dados.filiais.map((f) => (
                  <tr key={f.filial_id}>
                    <td>{f.filial}</td>
                    <td><Semaforo cor={f.cor} texto={pct(f.percentual)} /></td>
                    {MODULOS.map((m) => {
                      const b = f.modulos[m.chave];
                      return <td key={m.chave}>{b ? <Semaforo cor={b.cor} texto={b.total ? pct(b.percentual) : '—'} /> : '—'}</td>;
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
