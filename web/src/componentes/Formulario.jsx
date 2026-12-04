// Formulário montado a partir de uma lista de campos.
// Tipos: texto, email, senha, textarea, numero, data, datahora, hora, select, multi, checkbox, simnao, arquivo, tags, lista.
// Opções: "opcoes" (caminho em /opcoes, objeto ou lista) ou "fonte" (cadastro, ver fontes.js).
import { useEffect, useState } from 'react';
import { api, query } from '../api';
import { useSessao } from '../sessao';
import { FONTES } from '../fontes';

// Lê "asos.tipos" dentro de /opcoes; aceita também o próprio objeto/lista
export function resolverOpcoes(opcoes, origem) {
  const v = typeof origem === 'string' ? origem.split('.').reduce((o, k) => (o ? o[k] : undefined), opcoes) : origem;
  if (!v) return [];
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'object' ? x : { valor: x, rotulo: String(x) }));
  return Object.entries(v).map(([valor, rotulo]) => ({ valor, rotulo: typeof rotulo === 'object' ? rotulo.nome || valor : rotulo }));
}

// Valores iniciais: o que veio + padrões dos campos
export function valoresIniciais(campos, inicial = {}, ctx = {}) {
  const v = { ...inicial };
  for (const c of campos) {
    if (v[c.nome] !== undefined && v[c.nome] !== null) {
      if (c.tipo === 'data' && typeof v[c.nome] === 'string') v[c.nome] = v[c.nome].slice(0, 10);
      if (c.tipo === 'tags' && Array.isArray(v[c.nome])) v[c.nome] = v[c.nome].join(', ');
      continue;
    }
    const p = typeof c.padrao === 'function' ? c.padrao(ctx) : c.padrao;
    if (p !== undefined) v[c.nome] = p;
    else if (c.tipo === 'checkbox') v[c.nome] = false;
    else if (c.tipo === 'multi' || c.tipo === 'lista') v[c.nome] = [];
    else if (c.nome === 'filial_id' && ctx.filialId) v[c.nome] = String(ctx.filialId);
    else v[c.nome] = '';
  }
  return v;
}

// Converte o que está na tela para o corpo da API (números, listas, vazios fora)
export function montarCorpo(campos, valores) {
  const corpo = {};
  for (const c of campos) {
    if (c.mostrar && !c.mostrar(valores)) continue;
    if (c.somenteLeitura && !c.enviar) continue;
    let v = valores[c.nome];
    if (c.tipo === 'checkbox') { corpo[c.nome] = !!v; continue; }
    if (c.tipo === 'simnao') { if (v === 'sim') corpo[c.nome] = true; else if (v === 'nao') corpo[c.nome] = false; else if (v === 'na') corpo[c.nome] = null; continue; }
    if (c.tipo === 'lista') { corpo[c.nome] = (v || []).map((linha) => montarCorpo(c.subcampos, linha)); continue; }
    if (c.tipo === 'multi') { const l = (v || []).map((x) => (c.fonte || c.numerico ? Number(x) : x)); corpo[c.nome] = c.vazioNulo && !l.length ? null : l; continue; }
    if (v === '' || v === undefined || v === null) continue;
    if (c.tipo === 'tags') v = String(v).split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
    else if (c.tipo === 'numero' || ((c.fonte || c.numerico) && c.tipo === 'select')) v = Number(String(v).replace(',', '.'));
    corpo[c.nome] = v;
  }
  return corpo;
}

export function useOpcoesFonte(nomeFonte, { filialId, dependencia } = {}) {
  const [itens, setItens] = useState([]);
  const fonte = FONTES[nomeFonte];
  const params = {};
  if (fonte && fonte.porFilial && filialId) params.filial_id = filialId;
  if (fonte && fonte.dependeDe) params[fonte.dependeDe] = dependencia;
  const url = fonte ? fonte.rota + query(params) : null;
  const bloqueado = fonte && fonte.dependeDe && !dependencia;
  useEffect(() => {
    if (!url || bloqueado) { setItens([]); return undefined; }
    let vivo = true;
    api.lista(url).then((lista) => {
      if (!vivo) return;
      const base = fonte.expandir ? fonte.expandir(lista) : lista;
      setItens(base.filter(fonte.filtro || (() => true)).map((x) => ({ valor: String(x.id), rotulo: fonte.rotulo(x) })));
    }).catch(() => vivo && setItens([]));
    return () => { vivo = false; };
  }, [url, bloqueado]); // eslint-disable-line react-hooks/exhaustive-deps
  return itens;
}

function lerArquivo(arquivo) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(arquivo);
  });
}

function Opcoes({ campo, valores, filialPadrao, children }) {
  const { opcoes } = useSessao();
  const daFonte = useOpcoesFonte(campo.fonte, {
    filialId: valores.filial_id || filialPadrao,
    dependencia: campo.fonte && FONTES[campo.fonte] && FONTES[campo.fonte].dependeDe ? valores[FONTES[campo.fonte].dependeDe] : undefined
  });
  const lista = campo.fonte ? daFonte : resolverOpcoes(opcoes, typeof campo.opcoes === 'function' ? campo.opcoes(valores, opcoes) : campo.opcoes);
  return children(lista);
}

function Campo({ campo, valor, valores, alterar, filialPadrao }) {
  const id = `campo-${campo.nome}`;
  const comum = { id, name: campo.nome, required: campo.obrigatorio, disabled: campo.somenteLeitura };
  const mudar = (e) => alterar(campo.nome, e.target.value);

  let controle;
  switch (campo.tipo) {
    case 'oculto':
      return null;
    case 'textarea':
      controle = <textarea {...comum} rows={campo.linhas || 3} value={valor ?? ''} onChange={mudar} placeholder={campo.dica} />;
      break;
    case 'checkbox':
      return (
        <label className="campo campo-marcar">
          <input type="checkbox" checked={!!valor} onChange={(e) => alterar(campo.nome, e.target.checked)} disabled={campo.somenteLeitura} />
          <span>{campo.rotulo}</span>
          {campo.ajuda && <small>{campo.ajuda}</small>}
        </label>
      );
    case 'simnao':
      controle = (
        <select {...comum} value={valor ?? ''} onChange={mudar}>
          <option value="">—</option>
          <option value="sim">Sim</option>
          <option value="nao">Não</option>
          {campo.permiteNa && <option value="na">Não se aplica</option>}
        </select>
      );
      break;
    case 'select':
      controle = (
        <Opcoes campo={campo} valores={valores} filialPadrao={filialPadrao}>
          {(lista) => (
            <select {...comum} value={valor ?? ''} onChange={mudar}>
              <option value="">{campo.vazio || 'Selecione…'}</option>
              {lista.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
            </select>
          )}
        </Opcoes>
      );
      break;
    case 'multi':
      controle = (
        <Opcoes campo={campo} valores={valores} filialPadrao={filialPadrao}>
          {(lista) => (
            <div className="multi">
              {lista.length === 0 && <span className="sutil">Nenhuma opção disponível</span>}
              {lista.map((o) => {
                const marcados = (valor || []).map(String);
                const marcado = marcados.includes(String(o.valor));
                return (
                  <label key={o.valor} className="caixa-marcar">
                    <input type="checkbox" checked={marcado} disabled={campo.somenteLeitura}
                      onChange={() => alterar(campo.nome, marcado ? marcados.filter((x) => x !== String(o.valor)) : [...marcados, String(o.valor)])} />
                    {o.rotulo}
                  </label>
                );
              })}
            </div>
          )}
        </Opcoes>
      );
      break;
    case 'arquivo':
      controle = (
        <div className="arquivo">
          <input id={id} type="file" accept={campo.aceita || 'application/pdf,image/jpeg,image/png'} required={campo.obrigatorio && !valor}
            onChange={async (e) => { const f = e.target.files[0]; alterar(campo.nome, f ? await lerArquivo(f) : ''); }} />
          {campo.ajuda && <small className="sutil">{campo.ajuda}</small>}
        </div>
      );
      return <div className="campo"><label htmlFor={id}>{campo.rotulo}{campo.obrigatorio && ' *'}</label>{controle}</div>;
    case 'lista':
      return <CampoLista campo={campo} valor={valor || []} alterar={(v) => alterar(campo.nome, v)} filialPadrao={valores.filial_id || filialPadrao} />;
    default: {
      const tipos = { numero: 'number', data: 'date', datahora: 'datetime-local', hora: 'time', email: 'email', senha: 'password' };
      controle = <input {...comum} type={tipos[campo.tipo] || 'text'} step={campo.tipo === 'numero' ? campo.passo || 'any' : undefined}
        value={valor ?? ''} onChange={mudar} placeholder={campo.dica} maxLength={campo.max} />;
    }
  }
  return (
    <div className={`campo ${campo.largura === 'inteira' || campo.tipo === 'textarea' || campo.tipo === 'multi' ? 'inteira' : ''}`}>
      <label htmlFor={id}>{campo.rotulo}{campo.obrigatorio && ' *'}</label>
      {controle}
      {campo.ajuda && <small className="sutil">{campo.ajuda}</small>}
    </div>
  );
}

// Lista de itens (vítimas, participantes, componentes...): cada linha é um mini formulário
function CampoLista({ campo, valor, alterar, filialPadrao }) {
  const nova = () => valoresIniciais(campo.subcampos, {}, {});
  return (
    <fieldset className="campo inteira lista-itens">
      <legend>{campo.rotulo}{campo.obrigatorio && ' *'}</legend>
      {campo.ajuda && <small className="sutil">{campo.ajuda}</small>}
      {valor.map((linha, i) => (
        <div key={i} className="lista-linha">
          <div className="grade-campos">
            {campo.subcampos.filter((s) => !s.mostrar || s.mostrar(linha)).map((s) => resolver(s, linha)).map((s) => (
              <Campo key={s.nome} campo={{ ...s, nome: s.nome }} valor={linha[s.nome]} valores={{ filial_id: filialPadrao, ...linha }} filialPadrao={filialPadrao}
                alterar={(nome, v) => alterar(valor.map((l, j) => (j === i ? { ...l, [nome]: v } : l)))} />
            ))}
          </div>
          {!campo.fixo && <button type="button" className="link-mini" onClick={() => alterar(valor.filter((_, j) => j !== i))}>remover</button>}
        </div>
      ))}
      {!campo.fixo && <button type="button" className="secundario" onClick={() => alterar([...valor, nova()])}>+ {campo.adicionar || 'Adicionar'}</button>}
    </fieldset>
  );
}

// obrigatorio pode depender dos outros valores: (valores) => boolean
const resolver = (c, v) => (typeof c.obrigatorio === 'function' ? { ...c, obrigatorio: c.obrigatorio(v) } : c);

// Formulário completo: grava e mostra o erro do backend (com os detalhes, quando vierem)
export default function Formulario({ campos, inicial, enviar, rotuloEnviar = 'Salvar', aoConcluir, aoCancelar, extra }) {
  const { filialId, opcoes, usuario } = useSessao();
  const [valores, setValores] = useState(() => valoresIniciais(campos, inicial, { filialId, opcoes, usuario }));
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);

  function alterar(nome, v) {
    setValores((atual) => {
      const novo = { ...atual, [nome]: v };
      for (const c of campos) if (c.aoMudar && c.nome === nome) Object.assign(novo, c.aoMudar(v, novo, opcoes) || {});
      return novo;
    });
  }

  async function submeter(e) {
    e.preventDefault();
    setErro(null);
    const listaVazia = campos.map((c) => resolver(c, valores)).find((c) => ['lista', 'multi'].includes(c.tipo) && c.obrigatorio && (!c.mostrar || c.mostrar(valores)) && !(valores[c.nome] || []).length);
    if (listaVazia) { setErro(new Error(`${listaVazia.tipo === 'multi' ? 'Escolha' : 'Inclua'} pelo menos um item em "${listaVazia.rotulo}"`)); return; }
    setEnviando(true);
    try {
      const r = await enviar(montarCorpo(campos, valores), valores);
      if (aoConcluir) aoConcluir(r);
    } catch (err) {
      setErro(err);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form className="formulario" onSubmit={submeter}>
      <div className="grade-campos">
        {campos.filter((c) => !c.mostrar || c.mostrar(valores)).map((c) => resolver(c, valores)).map((c) => (
          c.tipo === 'secao'
            ? <h3 key={c.nome} className="secao inteira">{c.rotulo}</h3>
            : <Campo key={c.nome} campo={c} valor={valores[c.nome]} valores={valores} alterar={alterar} filialPadrao={filialId} />
        ))}
      </div>
      {extra && extra(valores)}
      {erro && <DetalheErro erro={erro} />}
      <div className="botoes-form">
        {aoCancelar && <button type="button" className="secundario" onClick={aoCancelar}>Cancelar</button>}
        <button type="submit" className="primario" disabled={enviando}>{enviando ? 'Salvando…' : rotuloEnviar}</button>
      </div>
    </form>
  );
}

// Erro do backend: a mensagem e, quando houver, a lista do que falta (participantes, funções...)
export function DetalheErro({ erro }) {
  const extras = erro.corpo ? Object.entries(erro.corpo).filter(([k]) => k !== 'error') : [];
  return (
    <div className="erro-caixa" role="alert">
      <strong>{erro.message}</strong>
      {extras.map(([k, v]) => (
        <ul key={k}>
          {(Array.isArray(v) ? v : [v]).map((x, i) => (
            <li key={i}>{typeof x === 'object' ? [x.funcionario || x.nome, x.papel, (x.problemas || []).join('; ')].filter(Boolean).join(' — ') || JSON.stringify(x) : String(x)}</li>
          ))}
        </ul>
      ))}
    </div>
  );
}
