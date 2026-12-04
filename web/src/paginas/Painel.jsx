import { Link } from 'react-router-dom';
import { query } from '../api';
import { useSessao } from '../sessao';
import { MODULOS } from '../modulos';
import { formatarData } from '../formato';
import { useApi, Semaforo, Estado, BotoesRelatorio } from '../componentes/comum';

const COM_RELATORIO = MODULOS.filter((m) => !m.semRelatorio);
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
    <>
      <div className="titulo-pagina">
        <div>
          <h1>Painel de conformidade</h1>
          <p className="subtitulo">Situação de cada módulo {filial ? `na ${filial.nome}` : 'em todas as filiais'}</p>
        </div>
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
        <div><strong>{pct(g.percentual)}</strong><span>em dia</span></div>
        <div><strong>{g.total}</strong><span>verificados</span></div>
        <div><strong className="txt-amarelo">{g.amarelo}</strong><span>em atenção</span></div>
        <div><strong className="txt-vermelho">{g.vermelho}</strong><span>críticos</span></div>
      </section>

      <section className="cartoes">
        {MODULOS.filter((m) => g.modulos[m.chave]).map((m) => {
          const b = g.modulos[m.chave];
          return (
            <Link key={m.chave} to={`/modulo/${m.chave}`} className="cartao">
              <span className="cartao-nome"><span className={`ponto ${b.cor}`} />{m.nome}</span>
              <span className="cartao-detalhe">{detalhe(b)}</span>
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
