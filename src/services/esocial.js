// eSocial SST: monta os XML dos eventos S-2210 (CAT), S-2220 (monitoramento da saúde / ASO) e S-2240
// (condições ambientais / agentes nocivos) a partir do que já está no sistema, confere o que falta para gerar
// e calcula a situação de cada obrigação (a enviar, atrasada, aguardando retorno, rejeitada, aceita).
// O XML sai sem assinatura: é assinado e transmitido pelo software de envio (certificado digital do empregador),
// que também valida no XSD oficial. A versão do leiaute fica em VERSAO_LEIAUTE.
const { hoje, somarDias, somarMeses, dataLocal, fimDoDia } = require('../utils/datas');
const { noEscopo } = require('../utils/escopo');
const { hashCanonico } = require('../utils/hash');
const { funcionariosNaData } = require('./historico');
const { laudosVigentes } = require('./laudos');
const { EXIGE_CAT, prazoCat } = require('./ocorrencias');

const VERSAO_LEIAUTE = 'v_S_01_03_00';
const VER_PROC = 'sesmt-api-1.0';
const TIPOS = { 'S-2210': 'Comunicação de acidente de trabalho', 'S-2220': 'Monitoramento da saúde do trabalhador', 'S-2240': 'Condições ambientais do trabalho — agentes nocivos' };
const ORIGEM = { 'S-2210': 'vitima', 'S-2220': 'aso', 'S-2240': 'exposicao' };
const RETORNOS = { enviado: 'Enviado (aguardando retorno)', aceito: 'Aceito (com recibo)', rejeitado: 'Rejeitado' };
const SITUACOES = ['envio_atrasado', 'rejeitado', 'dados_incompletos', 'a_enviar', 'aguardando_retorno', 'em_dia'];
const TP_CAT = { inicial: 1, reabertura: 2, obito: 3 };
const TP_ACID = { acidente_tipico: 1, doenca_ocupacional: 2, acidente_trajeto: 3 };
const LATERALIDADE = { nao_aplica: 0, esquerda: 1, direita: 2, ambas: 3 };
const TP_EXAME = { admissional: 0, periodico: 1, retorno_trabalho: 2, mudanca_risco: 3, monitoracao_pontual: 4, demissional: 9 };
const EXAME_CLINICO = '0295';       // tabela 27: avaliação clínica (anamnese, exame físico e mental)
const SEM_AGENTE = '09.01.001';     // tabela 24: ausência de agente nocivo ou de atividades previstas no Anexo IV do Decreto 3.048/1999
const EPI_COMPL = ['medProtecao', 'condFuncto', 'usoInint', 'przValid', 'periodicTroca', 'higienizacao'];

const br = (d) => d.split('-').reverse().join('/');
const digitos = (v) => String(v || '').replace(/\D/g, '');
const sn = (b) => (b ? 'S' : 'N');
const escapar = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cortar = (v, n) => (v === null || v === undefined ? null : String(v).trim().slice(0, n) || null);
// Dia 15 do mês seguinte (prazo do S-2220 e do S-2240)
const dia15DoMesSeguinte = (data) => `${somarMeses(`${data.slice(0, 7)}-01`, 1).slice(0, 7)}-15`;
const horaLocal = (instante) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  .format(new Date(instante)).replace(':', '');

// XML mínimo: [nome, filhos | valor]; valores nulos não geram a tag
function xml(no) {
  const [nome, conteudo, atributos] = no;
  const attrs = atributos ? Object.entries(atributos).map(([k, v]) => ` ${k}="${escapar(v)}"`).join('') : '';
  if (Array.isArray(conteudo)) {
    const filhos = conteudo.filter(Boolean).filter((f) => f[1] !== null && f[1] !== undefined && f[1] !== '').map(xml).join('');
    return `<${nome}${attrs}>${filhos}</${nome}>`;
  }
  return `<${nome}${attrs}>${escapar(conteudo)}</${nome}>`;
}

// Id do evento: ID + tipo de inscrição + inscrição com 14 posições (raiz do CNPJ completada com zeros) + AAAAMMDDHHMMSS + sequencial
function idEvento(cnpj, instante, sequencial) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
    .formatToParts(instante).reduce((o, x) => ({ ...o, [x.type]: x.value }), {});
  return `ID1${digitos(cnpj).slice(0, 8).padEnd(14, '0')}${p.year}${p.month}${p.day}${p.hour}${p.minute}${p.second}${String(sequencial).padStart(5, '0')}`;
}

function envelope(evento, id, { cnpj, tpAmb, indRetif = 1, nrRecibo = null, cpf, matricula }, corpo) {
  return '<?xml version="1.0" encoding="UTF-8"?>' + xml(['eSocial', [[evento, [
    ['ideEvento', [['indRetif', indRetif], ['nrRecibo', indRetif === 2 ? nrRecibo : null], ['tpAmb', tpAmb], ['procEmi', 1], ['verProc', VER_PROC]]],
    ['ideEmpregador', [['tpInsc', 1], ['nrInsc', digitos(cnpj).slice(0, 8)]]],
    ['ideVinculo', [['cpfTrab', digitos(cpf)], ['matricula', cortar(matricula, 30)]]],
    ...corpo
  ], { Id: id }]], { xmlns: `http://www.esocial.gov.br/schema/evt/${evento}/${VERSAO_LEIAUTE}` }]);
}

const codigo9 = (v) => /^\d{9}$/.test(digitos(v));
function faltasDoTrabalhador(f) {
  const faltas = [];
  if (digitos(f.cpf).length !== 11) faltas.push('CPF do funcionário');
  if (!f.matricula) faltas.push('matrícula do funcionário');
  return faltas;
}

// ---------- S-2210 ----------
async function dadosVitima(db, vitimaId) {
  return db('ocorrencia_vitimas as v').join('ocorrencias as o', 'o.id', 'v.ocorrencia_id').join('funcionarios as f', 'f.id', 'v.funcionario_id')
    .join('filiais as fi', 'fi.id', 'o.filial_id').where('v.id', vitimaId)
    .first('v.*', 'o.filial_id', 'o.tipo as tipo_ocorrencia', 'o.data_hora', 'o.local_descricao', 'o.tipo_local', 'o.horas_trabalhadas_antes', 'o.comunicou_policia',
      'o.status as status_ocorrencia', 'f.nome as funcionario', 'f.cpf', 'f.matricula', 'fi.cnpj', 'fi.logradouro', 'fi.numero as numero_endereco', 'fi.bairro',
      'fi.cep', 'fi.codigo_ibge', 'fi.uf');
}

function faltasS2210(v) {
  const faltas = faltasDoTrabalhador(v);
  if (!v.tipo_local) faltas.push('tipo de local do acidente (tabela do eSocial)');
  if (v.comunicou_policia === null || v.comunicou_policia === undefined) faltas.push('se houve comunicação à polícia');
  if (v.tipo_ocorrencia === 'acidente_tipico' && !/^\d{2}:\d{2}$/.test(v.horas_trabalhadas_antes || '')) faltas.push('horas trabalhadas antes do acidente (HH:MM)');
  if (!codigo9(v.situacao_geradora_codigo)) faltas.push('código da situação geradora (tabelas 15/16)');
  if (!codigo9(v.agente_causador_codigo)) faltas.push('código do agente causador (tabelas 14/15)');
  if (!codigo9(v.parte_corpo_codigo)) faltas.push('código da parte do corpo atingida (tabela 13)');
  if (!v.lateralidade) faltas.push('lateralidade');
  if (String(v.tipo_local) === '1' && (!v.logradouro || !v.codigo_ibge)) faltas.push('endereço da filial (logradouro e código IBGE do município)');
  if (v.atestado_data) {
    if (!codigo9(v.natureza_lesao_codigo)) faltas.push('código da natureza da lesão (tabela 17)');
    if (!/^[A-Z]\d{2,3}$/.test(String(v.cid || '').toUpperCase().replace('.', ''))) faltas.push('CID do atestado');
    if (!v.medico_nome || !v.medico_crm || !v.medico_uf) faltas.push('médico do atestado (nome, CRM e UF)');
  }
  return faltas;
}

function montarS2210(v, { id, tpAmb, indRetif, nrRecibo, tipoCat = 'inicial', catOrigemRecibo = null }) {
  const dtAcid = dataLocal(v.data_hora);
  const atestado = v.atestado_data ? ['atestado', [
    ['dtAtendimento', v.atestado_data], ['hrAtendimento', v.atestado_hora ? v.atestado_hora.replace(':', '') : null],
    ['indInternacao', sn(v.internacao)], ['durTrat', v.duracao_tratamento_dias || 0], ['indAfast', sn(v.houve_afastamento)],
    ['dscLesao', digitos(v.natureza_lesao_codigo)], ['diagProvavel', cortar(v.diagnostico, 100)], ['codCID', String(v.cid).toUpperCase().replace('.', '')],
    ['emitente', [['nmEmit', cortar(v.medico_nome, 70)], ['ideOC', 1], ['nrOC', cortar(digitos(v.medico_crm), 14)], ['ufOC', v.medico_uf]]]
  ]] : null;
  const tpLocal = Number(v.tipo_local);
  return envelope('evtCAT', id, { cnpj: v.cnpj, tpAmb, indRetif, nrRecibo, cpf: v.cpf, matricula: v.matricula }, [['cat', [
    ['dtAcid', dtAcid], ['tpAcid', TP_ACID[v.tipo_ocorrencia]], ['hrAcid', horaLocal(v.data_hora)],
    ['hrsTrabAntesAcid', v.horas_trabalhadas_antes ? v.horas_trabalhadas_antes.replace(':', '') : null],
    ['tpCat', TP_CAT[tipoCat]], ['indCatObito', sn(v.obito)], ['dtObito', v.obito ? v.data_obito : null], ['indComunPolicia', sn(v.comunicou_policia)],
    ['codSitGeradora', digitos(v.situacao_geradora_codigo)], ['iniciatCAT', 1], ['obsCAT', cortar(v.observacao, 999)],
    ['ultDiaTrab', v.houve_afastamento ? dtAcid : null], ['houveAfast', sn(v.houve_afastamento)],
    ['localAcidente', [
      ['tpLocal', tpLocal], ['dscLocal', cortar(v.local_descricao, 255)],
      ['dscLograd', tpLocal === 1 ? cortar(v.logradouro, 100) : null], ['nrLograd', tpLocal === 1 ? cortar(v.numero_endereco || 'S/N', 10) : null],
      ['bairro', tpLocal === 1 ? cortar(v.bairro, 90) : null], ['cep', tpLocal === 1 ? digitos(v.cep) || null : null],
      ['codMunic', tpLocal === 1 ? v.codigo_ibge : null], ['uf', tpLocal === 1 ? v.uf : null],
      tpLocal === 1 || tpLocal === 3 ? ['ideLocalAcid', [['tpInsc', 1], ['nrInsc', digitos(v.cnpj)]]] : null
    ]],
    ['parteAtingida', [['codParteAting', digitos(v.parte_corpo_codigo)], ['lateralidade', LATERALIDADE[v.lateralidade] ?? 0]]],
    ['agenteCausador', [['codAgntCausador', digitos(v.agente_causador_codigo)]]],
    atestado,
    catOrigemRecibo ? ['catOrigem', [['nrRecCatOrig', catOrigemRecibo]]] : null
  ]]]);
}

// ---------- S-2220 ----------
async function dadosAso(db, asoId) {
  return db('asos as a').join('funcionarios as f', 'f.id', 'a.funcionario_id').join('filiais as fi', 'fi.id', 'a.filial_id').where('a.id', asoId)
    .first('a.*', 'f.nome as funcionario', 'f.cpf', 'f.matricula', 'fi.cnpj');
}

function faltasS2220(a, cfg) {
  const faltas = faltasDoTrabalhador(a);
  if (TP_EXAME[a.tipo] === undefined) faltas.push('tipo do ASO');
  if (!digitos(a.medico_crm) || !a.medico_uf) faltas.push('CRM e UF do médico que emitiu o ASO');
  if (!cfg || !cfg.resp_monit_nome || !cfg.resp_monit_crm || !cfg.resp_monit_uf) faltas.push('médico responsável pelo PCMSO (configuração do eSocial da filial)');
  return faltas;
}

function montarS2220(a, cfg, { id, tpAmb, indRetif, nrRecibo, exames }) {
  const lista = exames && exames.length ? exames : [{ codigo: EXAME_CLINICO, data: a.data_exame, ordem: 1 }];
  return envelope('evtMonit', id, { cnpj: a.cnpj, tpAmb, indRetif, nrRecibo, cpf: a.cpf, matricula: a.matricula }, [['exMedOcup', [
    ['tpExameOcup', TP_EXAME[a.tipo]],
    ['aso', [
      ['dtAso', a.data_exame], ['resAso', a.resultado === 'inapto' ? 2 : 1],
      ...lista.map((e) => ['exame', [['dtExm', e.data], ['procRealizado', e.codigo], ['obsProc', cortar(e.observacao, 999)], ['ordExame', e.ordem || 1], ['indResult', e.resultado || null]]]),
      ['medico', [['nmMed', cortar(a.medico_nome, 70)], ['nrCRM', cortar(digitos(a.medico_crm), 10)], ['ufCRM', a.medico_uf]]]
    ]],
    ['respMonit', [['cpfResp', cfg.resp_monit_cpf || null], ['nmResp', cortar(cfg.resp_monit_nome, 70)], ['nrCRM', cortar(digitos(cfg.resp_monit_crm), 10)], ['ufCRM', cfg.resp_monit_uf]]]
  ]]]);
}

// ---------- S-2240 ----------
// Condição de cada funcionário na data: lotação (setor + função), conclusões do LTCAT vigente e a chave que muda quando algo muda
async function condicoes(db, req, filtros, { dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const pessoas = await funcionariosNaData(db, req, filtros, { dataBase });
  if (!pessoas.length) return [];
  const ids = pessoas.map((p) => p.id);
  const extras = new Map((await db('funcionarios').whereIn('id', ids).select('id', 'cpf', 'data_admissao')).map((f) => [f.id, f]));
  const lotacoes = await db('funcionario_lotacoes').whereIn('funcionario_id', ids).where('inicio', '<=', dataRef)
    .where((w) => w.whereNull('fim').orWhere('fim', '>=', dataRef)).orderBy([{ column: 'inicio', order: 'desc' }, { column: 'id', order: 'desc' }]).select('funcionario_id', 'inicio');
  const inicioLotacao = new Map();
  for (const l of lotacoes) if (!inicioLotacao.has(l.funcionario_id)) inicioLotacao.set(l.funcionario_id, l.inicio);
  const laudos = await laudosVigentes(db, { filialIds: [...new Set(pessoas.map((p) => p.filial_id))], tipos: ['ltcat'], dataBase });
  const ltcat = new Map(laudos.map((l) => [l.filial_id, l]));
  const filiais = new Map((await db('filiais').whereIn('id', [...new Set(pessoas.map((p) => p.filial_id))]).select('id', 'cnpj')).map((f) => [f.id, f]));
  const funcoes = new Map((await db('funcoes').whereIn('id', [...new Set(pessoas.map((p) => p.funcao_id).filter(Boolean))]).select('id', 'nome', 'descricao')).map((f) => [f.id, f]));
  return pessoas.map((p) => {
    const l = ltcat.get(p.filial_id);
    const conclusoes = l ? l.conclusoes.filter((c) => c.setor_id === p.setor_id && c.funcao_id === p.funcao_id) : [];
    const expostas = conclusoes.filter((c) => !c.sem_exposicao);
    const agentes = expostas.map((c) => ({ codigo: c.codigo_agente || null, agente: c.agente || null, epi_eficaz: c.epi_eficaz === undefined ? null : c.epi_eficaz }))
      .sort((a, b) => String(a.codigo).localeCompare(String(b.codigo)));
    const f = extras.get(p.id);
    const inicio = [inicioLotacao.get(p.id) || f.data_admissao, l ? l.data_emissao : null].filter(Boolean).sort().pop();
    return {
      funcionario_id: p.id, funcionario: p.nome, matricula: p.matricula, cpf: f.cpf, filial_id: p.filial_id, filial: p.filial, cnpj: filiais.get(p.filial_id).cnpj,
      setor_id: p.setor_id, setor: p.setor, funcao_id: p.funcao_id, funcao: p.funcao, atividade: (funcoes.get(p.funcao_id) || {}).descricao || p.funcao,
      laudo_id: l ? l.id : null, avaliado: conclusoes.length > 0, agentes, inicio,
      chave: hashCanonico({ setor_id: p.setor_id, funcao_id: p.funcao_id, agentes: agentes.length ? agentes : [{ codigo: SEM_AGENTE }] })
    };
  });
}

function faltasS2240(c, cfg) {
  const faltas = faltasDoTrabalhador(c);
  if (!c.laudo_id) faltas.push('LTCAT vigente na filial');
  else if (!c.avaliado) faltas.push('setor/função avaliado no LTCAT vigente');
  if (c.agentes.some((a) => !/^\d{2}\.\d{2}\.\d{3}$/.test(a.codigo || ''))) faltas.push('código do agente nocivo (tabela 24) nas conclusões do LTCAT');
  if (!cfg || !digitos(cfg.resp_reg_cpf) || !cfg.resp_reg_ide_oc || !cfg.resp_reg_nr_oc || !cfg.resp_reg_uf) faltas.push('responsável pelos registros ambientais (configuração do eSocial da filial)');
  return faltas;
}

// opcoes: { avaliacoes: { [codigo]: { tp_aval, int_conc, lim_tol, un_med, tec_medicao } }, epis: [CA], epi_compl: { medProtecao: true, ... } }
function montarS2240(c, cfg, { id, tpAmb, indRetif, nrRecibo, dtIni, avaliacoes = {}, epis = [], epiCompl = null }) {
  const agentes = c.agentes.length ? c.agentes : [{ codigo: SEM_AGENTE }];
  const agNoc = agentes.map((a) => {
    if (a.codigo === SEM_AGENTE) return ['agNoc', [['codAgNoc', SEM_AGENTE]]];
    const av = avaliacoes[a.codigo] || {};
    const quantitativo = Number(av.tp_aval) === 1;
    const utilizEpi = a.epi_eficaz === null ? 0 : 2;
    return ['agNoc', [
      ['codAgNoc', a.codigo], ['dscAgNoc', cortar(a.agente, 100)], ['tpAval', quantitativo ? 1 : 2],
      ['intConc', quantitativo ? av.int_conc : null], ['limTol', quantitativo ? av.lim_tol : null], ['unMed', quantitativo ? av.un_med : null], ['tecMedicao', quantitativo ? cortar(av.tec_medicao, 40) : null],
      ['epcEpi', [
        ['utilizEPC', 0], ['utilizEPI', utilizEpi], ['eficEpi', utilizEpi === 2 ? sn(a.epi_eficaz) : null],
        ...(utilizEpi === 2 ? epis.map((ca) => ['epi', [['docAval', ca]]]) : []),
        utilizEpi === 2 && epiCompl ? ['epiCompl', EPI_COMPL.map((k) => [k, sn(epiCompl[k])])] : null
      ]]
    ]];
  });
  return envelope('evtExpRisco', id, { cnpj: c.cnpj, tpAmb, indRetif, nrRecibo, cpf: c.cpf, matricula: c.matricula }, [['infoExpRisco', [
    ['dtIniCondicao', dtIni],
    ['infoAmb', [['localAmb', 1], ['dscSetor', cortar(c.setor, 100)], ['tpInsc', 1], ['nrInsc', digitos(c.cnpj)]]],
    ['infoAtiv', [['dscAtivDes', cortar(c.atividade, 999)]]],
    ...agNoc,
    ['respReg', [['cpfResp', digitos(cfg.resp_reg_cpf)], ['ideOC', cfg.resp_reg_ide_oc], ['dscOC', Number(cfg.resp_reg_ide_oc) === 9 ? cfg.resp_reg_dsc_oc : null],
      ['nrOC', cfg.resp_reg_nr_oc], ['ufOC', cfg.resp_reg_uf]]]
  ]]]);
}

// ---------- Situação ----------
// Estado de uma obrigação pelos eventos já gerados (o mais recente vale) e seus retornos
function estado(eventos, retornos, prazo, dataRef) {
  const ultimoRetorno = (e) => retornos.filter((r) => r.evento_id === e.id).sort((a, b) => b.id - a.id)[0] || null;
  const aceitoAlgum = eventos.some((e) => (ultimoRetorno(e) || {}).situacao === 'aceito');
  const ultimo = eventos.slice().sort((a, b) => b.id - a.id)[0];
  if (!ultimo) return { situacao: prazo < dataRef ? 'envio_atrasado' : 'a_enviar', evento_id: null };
  const r = ultimoRetorno(ultimo);
  if (!r) return { situacao: !aceitoAlgum && prazo < dataRef ? 'envio_atrasado' : 'a_enviar', evento_id: ultimo.id };
  return { situacao: { enviado: 'aguardando_retorno', rejeitado: 'rejeitado', aceito: 'em_dia' }[r.situacao], evento_id: ultimo.id, recibo: r.recibo };
}

async function situacaoEsocial(db, req, filtros = {}, { dias = 30, dataBase = null } = {}) {
  const dataRef = dataBase || hoje();
  const corte = dataBase ? fimDoDia(dataBase) : null;
  const cq = noEscopo(db('esocial_config as c'), req, 'c.filial_id').join('filiais as f', 'f.id', 'c.filial_id').select('c.*', 'f.nome as filial');
  if (filtros.filial_id) cq.where('c.filial_id', filtros.filial_id);
  const configs = await cq;
  if (!configs.length) return [];
  const cfgDa = new Map(configs.map((c) => [c.filial_id, c]));
  const filialIds = configs.map((c) => c.filial_id);

  const eq = db('esocial_eventos').whereIn('filial_id', filialIds).select('id', 'tipo', 'origem_id', 'funcionario_id', 'chave_condicao');
  if (corte) eq.where('created_at', '<', corte);
  const eventos = await eq;
  const rq = db('esocial_retornos').whereIn('evento_id', eventos.length ? eventos.map((e) => e.id) : [0]).select('id', 'evento_id', 'situacao', 'recibo');
  if (corte) rq.where('created_at', '<', corte);
  const retornos = await rq;
  const doTipo = (tipo, origemId) => eventos.filter((e) => e.tipo === tipo && e.origem_id === origemId);

  const itens = [];
  const add = (cfg, tipo, base, prazo, faltas, evs) => {
    const est = estado(evs, retornos, prazo, dataRef);
    let { situacao } = est;
    let detalhe = null;
    if (!est.evento_id && faltas.length) { situacao = 'dados_incompletos'; detalhe = `falta: ${faltas.join('; ')}`; }
    if (situacao === 'em_dia') detalhe = `recibo ${est.recibo}`;
    if (situacao === 'a_enviar' && prazo <= somarDias(dataRef, dias)) detalhe = detalhe || `prazo ${br(prazo)}`;
    itens.push({ filial_id: cfg.filial_id, filial: cfg.filial, tipo, ...base, vencimento: prazo, situacao, atrasado: prazo < dataRef && situacao !== 'em_dia' && situacao !== 'aguardando_retorno',
      evento_id: est.evento_id, detalhe: detalhe || (situacao === 'rejeitado' ? 'corrigir e gerar de novo' : null) });
  };

  // S-2210: vítimas empregadas de acidente/doença com lesão ou óbito (CAT já registrada na ocorrência também resolve)
  const vq = db('ocorrencia_vitimas as v').join('ocorrencias as o', 'o.id', 'v.ocorrencia_id').join('funcionarios as f', 'f.id', 'v.funcionario_id')
    .whereIn('o.filial_id', filialIds).whereIn('o.tipo', EXIGE_CAT).whereNot('o.status', 'cancelada').where('v.vinculo', 'empregado')
    .where((w) => w.where('v.houve_lesao', true).orWhere('v.obito', true)).where('o.data_hora', '<', fimDoDia(dataRef))
    .select('v.id', 'o.filial_id', 'o.data_hora', 'v.obito', 'f.id as funcionario_id', 'f.nome as funcionario');
  const vitimas = (await vq).filter((v) => dataLocal(v.data_hora) >= cfgDa.get(v.filial_id).inicio_obrigatoriedade);
  const catsQ = db('cats as c').leftJoin('cat_anulacoes as n', 'n.cat_id', 'c.id').whereNull('n.id').whereIn('c.vitima_id', vitimas.length ? vitimas.map((v) => v.id) : [0])
    .whereIn('c.tipo', ['inicial', 'obito']).select('c.vitima_id', 'c.numero');
  if (corte) catsQ.where('c.created_at', '<', corte);
  const cats = new Map((await catsQ).map((c) => [c.vitima_id, c.numero]));
  for (const v of vitimas) {
    const cfg = cfgDa.get(v.filial_id);
    const data = dataLocal(v.data_hora);
    const base = { origem_id: v.id, funcionario_id: v.funcionario_id, funcionario: v.funcionario, data_referencia: data };
    if (cats.has(v.id)) {
      itens.push({ filial_id: cfg.filial_id, filial: cfg.filial, tipo: 'S-2210', ...base, vencimento: prazoCat(data, v.obito), situacao: 'em_dia', atrasado: false, evento_id: null, detalhe: `CAT ${cats.get(v.id)} registrada na ocorrência` });
      continue;
    }
    add(cfg, 'S-2210', base, prazoCat(data, v.obito), faltasS2210(await dadosVitima(db, v.id)), doTipo('S-2210', v.id));
  }

  // S-2220: ASOs válidos desde o início da obrigatoriedade
  const asos = await db('asos as a').leftJoin('aso_anulacoes as n', 'n.aso_id', 'a.id').whereNull('n.id').join('funcionarios as f', 'f.id', 'a.funcionario_id')
    .whereIn('a.filial_id', filialIds).where('a.data_exame', '<=', dataRef).modify((q) => { if (corte) q.where('a.created_at', '<', corte); })
    .select('a.id', 'a.filial_id', 'a.tipo', 'a.data_exame', 'a.medico_crm', 'a.medico_uf', 'f.id as funcionario_id', 'f.nome as funcionario', 'f.cpf', 'f.matricula');
  for (const a of asos) {
    const cfg = cfgDa.get(a.filial_id);
    if (a.data_exame < cfg.inicio_obrigatoriedade) continue;
    add(cfg, 'S-2220', { origem_id: a.id, funcionario_id: a.funcionario_id, funcionario: a.funcionario, data_referencia: a.data_exame },
      dia15DoMesSeguinte(a.data_exame), faltasS2220(a, cfg), doTipo('S-2220', a.id));
  }

  // S-2240: condição atual de cada funcionário; muda a condição (lotação ou LTCAT com outros agentes), novo evento
  for (const c of await condicoes(db, req, { filial_id: filtros.filial_id }, { dataBase })) {
    const cfg = cfgDa.get(c.filial_id);
    if (!cfg) continue;
    const dtIni = [c.inicio, cfg.inicio_obrigatoriedade].filter(Boolean).sort().pop();
    const daCondicao = eventos.filter((e) => e.tipo === 'S-2240' && e.funcionario_id === c.funcionario_id && e.chave_condicao === c.chave);
    add(cfg, 'S-2240', { origem_id: c.funcionario_id, funcionario_id: c.funcionario_id, funcionario: c.funcionario, data_referencia: dtIni },
      dia15DoMesSeguinte(dtIni), faltasS2240(c, cfg), daCondicao);
  }
  return itens.sort((a, b) => a.filial.localeCompare(b.filial) || a.tipo.localeCompare(b.tipo) || a.funcionario.localeCompare(b.funcionario));
}

module.exports = {
  VERSAO_LEIAUTE, TIPOS, ORIGEM, RETORNOS, SITUACOES, TP_CAT, TP_EXAME, EXAME_CLINICO, SEM_AGENTE, EPI_COMPL,
  dia15DoMesSeguinte, idEvento, xml, dadosVitima, faltasS2210, montarS2210, dadosAso, faltasS2220, montarS2220,
  condicoes, faltasS2240, montarS2240, estado, situacaoEsocial
};
