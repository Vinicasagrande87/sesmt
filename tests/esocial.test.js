// eSocial SST: prazos (1º dia útil / dia 15 do mês seguinte), Id do evento, configuração por filial, dados faltando,
// XML do S-2210, S-2220 e S-2240, perfil de saúde no S-2220, retornos (enviado, aceito, rejeitado), CAT registrada
// pelo recibo, retificação, nova condição pelo LTCAT, "como estava em", semáforo, relatório, avisos, fechamento e travas.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { iniciarAmbiente } = require('./ambiente');
const { hoje, somarDias } = require('../src/utils/datas');
const E = require('../src/services/esocial');

let amb;
const tk = {};
const ids = {};
const api = (...args) => amb.chamar(...args);
const HOJE = hoje();
const D = somarDias(HOJE, -5);
const pdf = () => 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n% documento\n%%EOF').toString('base64');
const pendencias = async (query = '') => (await api('GET', `/esocial/pendencias?todas=true${query}`, { token: tk.admin })).body;
const sit = (p, tipo) => p.itens.filter((i) => i.tipo === tipo).map((i) => i.situacao).sort();
const gerar = (body, token = tk.tecA) => api('POST', '/esocial/eventos', { token, body });
const retorno = (id, body, token = tk.tecA) => api('POST', `/esocial/eventos/${id}/retorno`, { token, body });
const EPI_OK = { medProtecao: true, condFuncto: true, usoInint: true, przValid: true, periodicTroca: true, higienizacao: true };

before(async () => {
  amb = await iniciarAmbiente();
  await amb.criarUsuarioNoBanco({ nome: 'Matriz', email: 'admin@exemplo.com', senha: 'senha-admin', perfil: 'admin' });
  tk.admin = await amb.login('admin@exemplo.com', 'senha-admin');
  ids.A = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade A', cnpj: '11222333000181', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro',
    logradouro: 'Rua Exemplo', numero: '100', cep: '90000000', codigo_ibge: '4300000' } })).body.id;
  ids.B = (await api('POST', '/filiais', { token: tk.admin, body: { nome: 'Unidade B', cnpj: '11444777000161', uf: 'RS', cidade: 'Exemplo', bairro: 'Centro' } })).body.id;
  for (const [nome, perfil, filiais] of [['tecA', 'tecnico', [ids.A]], ['gestorA', 'gestor', [ids.A]], ['saudeA', 'saude', [ids.A]], ['tecB', 'tecnico', [ids.B]]]) {
    await api('POST', '/usuarios', { token: tk.admin, body: { nome, email: `${nome}@exemplo.com`, senha: 'senha1234', perfil, filiais } });
    tk[nome] = await amb.login(`${nome}@exemplo.com`, 'senha1234');
  }
  ids.setor = (await api('POST', '/setores', { token: tk.admin, body: { filial_id: ids.A, nome: 'Manutenção' } })).body.id;
  ids.funcao = (await api('POST', '/funcoes', { token: tk.admin, body: { nome: 'Eletricista', descricao: 'Manutenção elétrica predial' } })).body.id;
  const f = await api('POST', '/funcionarios', { token: tk.admin, body: { matricula: '100', nome: 'Ana', cpf: '52998224725', data_nascimento: '1990-01-01',
    data_admissao: '2020-01-10', filial_id: ids.A, setor_id: ids.setor, funcao_id: ids.funcao } });
  ids.ana = f.body.id;
  const l = await api('POST', '/laudos', { token: tk.tecA, body: { filial_id: ids.A, tipo: 'ltcat', data_emissao: somarDias(HOJE, -100), arquivo: pdf(),
    responsavel_nome: 'Eng. Exemplo', responsavel_registro: 'CREA-RS 000000',
    conclusoes: [{ setor_id: ids.setor, funcao_id: ids.funcao, agente: 'Ruído contínuo 88 dB(A)', codigo_agente: '02.01.001', epi_eficaz: true, aposentadoria_especial: 25 }] } });
  assert.equal(l.status, 201, JSON.stringify(l.body));
  const a = await api('POST', '/asos', { token: tk.saudeA, body: { funcionario_id: ids.ana, tipo: 'periodico', data_exame: HOJE, resultado: 'apto',
    medico_nome: 'Dra. Exemplo', medico_crm: '12345', medico_uf: 'RS', arquivo: pdf() } });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  ids.aso = a.body.id;
  const o = await api('POST', '/ocorrencias', { token: tk.tecA, body: { filial_id: ids.A, tipo: 'acidente_tipico', data_hora: `${D}T14:30`, local_descricao: 'Oficina',
    tipo_local: '1', descricao: 'A lixadeira escapou e atingiu a mão esquerda.', gravidade: 'moderada', horas_trabalhadas_antes: '03:30', comunicou_policia: false,
    vitimas: [{ vinculo: 'empregado', funcionario_id: ids.ana, parte_corpo: 'Mão', parte_corpo_codigo: '755010000', lateralidade: 'esquerda', natureza_lesao: 'Corte',
      natureza_lesao_codigo: '702040000', agente_causador: 'Lixadeira', agente_causador_codigo: '302010600', situacao_geradora: 'Impacto', situacao_geradora_codigo: '200004300',
      houve_afastamento: true, data_afastamento: somarDias(D, 1) }] } });
  assert.equal(o.status, 201, JSON.stringify(o.body));
  ids.ocorrencia = o.body.id;
  ids.vitima = o.body.vitimas[0].id;
});

after(async () => { if (amb) await amb.encerrar(); });

test('prazos, Id do evento e XML', () => {
  assert.equal(E.dia15DoMesSeguinte('2026-12-04'), '2027-01-15');
  assert.equal(E.dia15DoMesSeguinte('2026-01-31'), '2026-02-15');
  const id = E.idEvento('11222333000181', new Date('2026-12-04T13:05:09Z'), 7);
  assert.equal(id, 'ID1112223330000002026120410050900007', 'raiz do CNPJ com zeros, hora de Brasília');
  assert.equal(id.length, 36);
  assert.equal(E.xml(['a', [['b', 'x & <y>'], ['c', null], ['d', [['e', 1]]]]]), '<a><b>x &amp; &lt;y&gt;</b><d><e>1</e></d></a>');
});

test('configuração da filial: gestão; sem configuração não há cobrança nem geração', async () => {
  assert.deepEqual((await pendencias()).itens, []);
  assert.equal((await gerar({ tipo: 'S-2240', origem_id: ids.ana, epi_compl: EPI_OK })).status, 409);
  assert.equal((await api('PUT', `/esocial/config/${ids.A}`, { token: tk.tecA, body: { inicio_obrigatoriedade: '2022-01-10' } })).status, 403);
  assert.equal((await api('PUT', `/esocial/config/${ids.A}`, { token: tk.gestorA, body: { tp_amb: 2 } })).status, 400, 'primeira vez sem início');
  assert.equal((await api('PUT', `/esocial/config/${ids.A}`, { token: tk.gestorA, body: { inicio_obrigatoriedade: '2022-01-10', resp_reg_cpf: '123' } })).status, 400);
  const c = await api('PUT', `/esocial/config/${ids.A}`, { token: tk.gestorA, body: { inicio_obrigatoriedade: '2022-01-10' } });
  assert.equal(c.status, 200);
  assert.equal(c.body.tp_amb, 2, 'produção restrita por padrão');
  const p = await pendencias();
  assert.deepEqual(sit(p, 'S-2210'), ['envio_atrasado'], 'CAT vence no 1º dia útil seguinte');
  assert.deepEqual(sit(p, 'S-2220'), ['dados_incompletos'], 'falta o médico do PCMSO');
  assert.deepEqual(sit(p, 'S-2240'), ['dados_incompletos'], 'falta o responsável pelos registros ambientais');
  assert.match(p.itens.find((i) => i.tipo === 'S-2240').detalhe, /responsável pelos registros ambientais/);
  assert.equal((await gerar({ tipo: 'S-2240', origem_id: ids.ana, epi_compl: EPI_OK })).status, 400);
  await api('PUT', `/esocial/config/${ids.A}`, { token: tk.gestorA, body: { resp_monit_nome: 'Dr. Coordenador', resp_monit_crm: '54321', resp_monit_uf: 'rs',
    resp_reg_nome: 'Eng. Exemplo', resp_reg_cpf: '15350946056', resp_reg_ide_oc: 4, resp_reg_nr_oc: '000000', resp_reg_uf: 'RS' } });
  const p2 = await pendencias();
  assert.deepEqual(sit(p2, 'S-2220'), ['a_enviar'], 'ASO de hoje: até o dia 15 do mês seguinte');
  assert.deepEqual(sit(p2, 'S-2240'), ['envio_atrasado'], 'condição desde o LTCAT de 100 dias atrás');
  const painel = (await api('GET', `/painel/conformidade?filial_id=${ids.A}`, { token: tk.admin })).body;
  assert.equal(painel.filiais[0].modulos.esocial.cor, 'vermelho');
  const previa = JSON.stringify((await api('GET', '/avisos/previa', { token: tk.admin })).body);
  assert.ok(previa.includes('S-2210 (Comunicação de acidente de trabalho) — Ana'));
  assert.equal((await api('GET', '/relatorios/esocial?formato=pdf&todas=true', { token: tk.admin })).status, 200);
});

test('gerar: S-2220 só com perfil de saúde; XML de cada evento com os dados do sistema', async () => {
  assert.equal((await gerar({ tipo: 'S-2220', origem_id: ids.aso })).status, 403);
  assert.equal((await gerar({ tipo: 'S-2220', origem_id: ids.aso, exames: [{ codigo: '0281', data: HOJE }] }, tk.saudeA)).status, 400, 'sem a avaliação clínica');
  const s2220 = await gerar({ tipo: 'S-2220', origem_id: ids.aso }, tk.saudeA);
  assert.equal(s2220.status, 201, JSON.stringify(s2220.body));
  ids.e2220 = s2220.body.id;
  const x1 = s2220.body.xml;
  assert.match(x1, /xmlns="http:\/\/www\.esocial\.gov\.br\/schema\/evt\/evtMonit\/v_S_01_03_00"/);
  assert.match(x1, /<ideEmpregador><tpInsc>1<\/tpInsc><nrInsc>11222333<\/nrInsc><\/ideEmpregador>/);
  assert.match(x1, /<cpfTrab>52998224725<\/cpfTrab><matricula>100<\/matricula>/);
  assert.match(x1, /<tpExameOcup>1<\/tpExameOcup><aso><dtAso>[\d-]+<\/dtAso><resAso>1<\/resAso><exame><dtExm>[\d-]+<\/dtExm><procRealizado>0295<\/procRealizado>/);
  assert.match(x1, /<respMonit><nmResp>Dr\. Coordenador<\/nmResp><nrCRM>54321<\/nrCRM><ufCRM>RS<\/ufCRM><\/respMonit>/);
  assert.match(s2220.body.hash_xml, /^[0-9a-f]{64}$/);

  assert.equal((await gerar({ tipo: 'S-2240', origem_id: ids.ana })).status, 400, 'EPI no LTCAT: exige as condições da NR-6');
  assert.equal((await gerar({ tipo: 'S-2240', origem_id: ids.ana, epi_compl: EPI_OK }, tk.tecB)).status, 404);
  const s2240 = await gerar({ tipo: 'S-2240', origem_id: ids.ana, epi_compl: EPI_OK, epis: ['12345'],
    avaliacoes: { '02.01.001': { tp_aval: 1, int_conc: 88, lim_tol: 85, un_med: 47, tec_medicao: 'NHO 01' } } });
  assert.equal(s2240.status, 201, JSON.stringify(s2240.body));
  ids.e2240 = s2240.body.id;
  const x2 = s2240.body.xml;
  assert.match(x2, /<dtIniCondicao>[\d-]+<\/dtIniCondicao><infoAmb><localAmb>1<\/localAmb><dscSetor>Manutenção<\/dscSetor><tpInsc>1<\/tpInsc><nrInsc>11222333000181<\/nrInsc>/);
  assert.match(x2, /<dscAtivDes>Manutenção elétrica predial<\/dscAtivDes>/);
  assert.match(x2, /<codAgNoc>02\.01\.001<\/codAgNoc><dscAgNoc>Ruído contínuo 88 dB\(A\)<\/dscAgNoc><tpAval>1<\/tpAval><intConc>88<\/intConc><limTol>85<\/limTol>/);
  assert.match(x2, /<utilizEPC>0<\/utilizEPC><utilizEPI>2<\/utilizEPI><eficEpi>S<\/eficEpi><epi><docAval>12345<\/docAval><\/epi><epiCompl><medProtecao>S<\/medProtecao>/);
  assert.match(x2, /<respReg><cpfResp>15350946056<\/cpfResp><ideOC>4<\/ideOC><nrOC>000000<\/nrOC><ufOC>RS<\/ufOC><\/respReg>/);

  const s2210 = await gerar({ tipo: 'S-2210', origem_id: ids.vitima });
  assert.equal(s2210.status, 201, JSON.stringify(s2210.body));
  ids.e2210 = s2210.body.id;
  const x3 = s2210.body.xml;
  assert.match(x3, new RegExp(`<dtAcid>${D}</dtAcid><tpAcid>1</tpAcid><hrAcid>1430</hrAcid><hrsTrabAntesAcid>0330</hrsTrabAntesAcid><tpCat>1</tpCat><indCatObito>N</indCatObito><indComunPolicia>N</indComunPolicia>`));
  assert.match(x3, /<codSitGeradora>200004300<\/codSitGeradora><iniciatCAT>1<\/iniciatCAT>/);
  assert.match(x3, /<localAcidente><tpLocal>1<\/tpLocal><dscLocal>Oficina<\/dscLocal><dscLograd>Rua Exemplo<\/dscLograd><nrLograd>100<\/nrLograd>.*<codMunic>4300000<\/codMunic><uf>RS<\/uf><ideLocalAcid><tpInsc>1<\/tpInsc><nrInsc>11222333000181<\/nrInsc><\/ideLocalAcid><\/localAcidente>/);
  assert.match(x3, /<parteAtingida><codParteAting>755010000<\/codParteAting><lateralidade>1<\/lateralidade><\/parteAtingida><agenteCausador><codAgntCausador>302010600<\/codAgntCausador><\/agenteCausador>/);
  assert.equal((await gerar({ tipo: 'S-2210', origem_id: ids.vitima, tipo_cat: 'reabertura' })).status, 400, 'reabertura sem o recibo da inicial');

  const p = await pendencias();
  assert.deepEqual([...sit(p, 'S-2210'), ...sit(p, 'S-2220'), ...sit(p, 'S-2240')], ['envio_atrasado', 'a_enviar', 'envio_atrasado'], 'gerar não basta: o atraso só acaba com o envio');
  const xmlTec = await api('GET', `/esocial/eventos/${ids.e2220}/xml`, { token: tk.tecA });
  assert.equal(xmlTec.status, 403, 'XML do ASO: só saúde');
  const xml = await api('GET', `/esocial/eventos/${ids.e2240}/xml`, { token: tk.tecA });
  assert.match(xml.headers.get('content-type'), /application\/xml/);
  const lista = await api('GET', `/esocial/eventos?filial_id=${ids.A}&pagina=1`, { token: tk.tecA });
  assert.equal(lista.headers.get('x-total-count'), '3');
  assert.ok(lista.body.every((e) => e.situacao === 'gerado' && e.xml === undefined));
});

test('retornos: enviado, aceito (CAT registrada na ocorrência), rejeitado; retificação', async () => {
  assert.equal((await retorno(ids.e2220, { situacao: 'enviado' })).status, 403, 'S-2220: saúde');
  assert.equal((await retorno(ids.e2220, { situacao: 'enviado' }, tk.saudeA)).status, 201);
  assert.equal((await retorno(ids.e2220, { situacao: 'enviado' }, tk.saudeA)).status, 409);
  assert.deepEqual(sit(await pendencias(), 'S-2220'), ['aguardando_retorno']);
  assert.equal((await retorno(ids.e2220, { situacao: 'aceito' }, tk.saudeA)).status, 400, 'aceito sem recibo');
  assert.equal((await retorno(ids.e2220, { situacao: 'aceito', recibo: '1.2.0000000000000000001' }, tk.saudeA)).status, 201);
  assert.equal((await retorno(ids.e2220, { situacao: 'rejeitado', mensagem: 'x' }, tk.saudeA)).status, 409, 'já aceito');

  assert.equal((await retorno(ids.e2210, { situacao: 'aceito', recibo: '1.2.0000000000000000002' })).status, 201);
  const cat = await amb.knex('cats').where({ vitima_id: ids.vitima }).first();
  assert.equal(cat.numero, '1.2.0000000000000000002', 'CAT aceita fica registrada na ocorrência');
  assert.equal(cat.tipo, 'inicial');

  assert.equal((await retorno(ids.e2240, { situacao: 'rejeitado' })).status, 400, 'rejeitado sem mensagem');
  assert.equal((await retorno(ids.e2240, { situacao: 'rejeitado', mensagem: 'Erro 1234: campo inválido' })).status, 201);
  let p = await pendencias();
  assert.deepEqual(sit(p, 'S-2210'), ['em_dia']);
  assert.deepEqual(sit(p, 'S-2220'), ['em_dia']);
  assert.deepEqual(sit(p, 'S-2240'), ['rejeitado']);
  assert.equal((await gerar({ tipo: 'S-2240', origem_id: ids.ana, epi_compl: EPI_OK, retificar_evento_id: ids.e2240 })).status, 409, 'só retifica aceito');
  const novo = await gerar({ tipo: 'S-2240', origem_id: ids.ana, epi_compl: EPI_OK });
  assert.equal((await retorno(novo.body.id, { situacao: 'aceito', recibo: '1.2.0000000000000000003' })).status, 201);
  ids.e2240b = novo.body.id;

  const ret = await gerar({ tipo: 'S-2220', origem_id: ids.aso, retificar_evento_id: ids.e2220 }, tk.saudeA);
  assert.equal(ret.status, 201);
  assert.equal(ret.body.ind_retif, 2);
  assert.match(ret.body.xml, /<indRetif>2<\/indRetif><nrRecibo>1\.2\.0000000000000000001<\/nrRecibo>/);
  p = await pendencias();
  assert.deepEqual(sit(p, 'S-2240'), ['em_dia']);
  assert.deepEqual(sit(p, 'S-2220'), ['a_enviar'], 'retificação gerada, falta enviar (mas não está atrasada)');
});

test('nova condição pelo LTCAT, como estava em, fechamento, travas e opções', async () => {
  // Novo LTCAT sem exposição: a condição muda e pede um S-2240 novo, com o código de ausência de agente
  await api('POST', '/laudos', { token: tk.tecA, body: { filial_id: ids.A, tipo: 'ltcat', data_emissao: HOJE, arquivo: pdf(), responsavel_nome: 'Eng. Exemplo',
    responsavel_registro: 'CREA-RS 000000', conclusoes: [{ setor_id: ids.setor, funcao_id: ids.funcao, sem_exposicao: true }] } });
  assert.deepEqual(sit(await pendencias(), 'S-2240'), ['a_enviar']);
  const s = await gerar({ tipo: 'S-2240', origem_id: ids.ana });
  assert.equal(s.status, 201, JSON.stringify(s.body));
  assert.match(s.body.xml, new RegExp(`<dtIniCondicao>${HOJE}</dtIniCondicao>.*<agNoc><codAgNoc>09\\.01\\.001</codAgNoc></agNoc>`));

  // Há 200 dias: não havia ASO nem acidente; o LTCAT ainda não tinha sido emitido
  const antes = await pendencias(`&data_base=${somarDias(HOJE, -200)}`);
  assert.deepEqual(sit(antes, 'S-2210'), []);
  assert.deepEqual(sit(antes, 'S-2220'), []);
  assert.deepEqual(sit(antes, 'S-2240'), ['dados_incompletos']);

  const { impressoesDoMes } = require('../src/services/fechamento');
  const imp = await impressoesDoMes(amb.knex, ids.A, HOJE.slice(0, 7));
  assert.ok(imp.esocial_eventos.length === 6 && imp.esocial_retornos.length === 5);
  await assert.rejects(amb.knex('esocial_eventos').where({ id: ids.e2240 }).update({ xml: '<x/>' }), /só aceita inclusão/);
  const o = (await api('GET', '/opcoes', { token: tk.admin })).body;
  assert.equal(o.esocial.versao_leiaute, 'v_S_01_03_00');
  assert.equal(o.esocial.situacoes.envio_atrasado, 'Envio atrasado');
});
