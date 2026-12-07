const express = require('express');
const routes = express.Router();

const FilialController = require('./controllers/FilialController');
const PredioController = require('./controllers/PredioController');
const SetorController = require('./controllers/SetorController');
const FuncaoController = require('./controllers/FuncaoController');
const FuncionarioController = require('./controllers/FuncionarioController');
const EpiController = require('./controllers/EpiController');
const EntregaController = require('./controllers/EntregaController');
const EstoqueController = require('./controllers/EstoqueController');
const FornecedorController = require('./controllers/FornecedorController');
const TransferenciaController = require('./controllers/TransferenciaController');
const ArquivoController = require('./controllers/ArquivoController');
const OcorrenciaController = require('./controllers/OcorrenciaController');
const AcaoController = require('./controllers/AcaoController');
const PermissaoTrabalhoController = require('./controllers/PermissaoTrabalhoController');
const TerceiroController = require('./controllers/TerceiroController');
const CipaController = require('./controllers/CipaController');
const DdsController = require('./controllers/DdsController');
const CampanhaController = require('./controllers/CampanhaController');
const TreinamentoController = require('./controllers/TreinamentoController');
const CertificadoController = require('./controllers/CertificadoController');
const AuthController = require('./controllers/AuthController');
const UsuarioController = require('./controllers/UsuarioController');
const AuditoriaController = require('./controllers/AuditoriaController');
const TurmaController = require('./controllers/TurmaController');
const VerificacaoController = require('./controllers/VerificacaoController');
const AsoController = require('./controllers/AsoController');
const PgrController = require('./controllers/PgrController');
const OrdemServicoController = require('./controllers/OrdemServicoController');
const PpciController = require('./controllers/PpciController');
const EquipamentoIncendioController = require('./controllers/EquipamentoIncendioController');
const RelatorioController = require('./controllers/RelatorioController');
const FechamentoController = require('./controllers/FechamentoController');
const AvisoController = require('./controllers/AvisoController');
const OpcaoController = require('./controllers/OpcaoController');
const SesmtController = require('./controllers/SesmtController');
const LaudoController = require('./controllers/LaudoController');
const Nr13Controller = require('./controllers/Nr13Controller');
const ChecklistController = require('./controllers/ChecklistController');
const BrigadaController = require('./controllers/BrigadaController');
const ProdutoQuimicoController = require('./controllers/ProdutoQuimicoController');
const EsocialController = require('./controllers/EsocialController');
const { autenticar, permitir } = require('./middlewares/auth');

// Quem pode o quê (o filtro por filial é feito dentro de cada controller)
const matriz = permitir('admin');                                   // catálogos, filiais, usuários
const gestao = permitir('admin', 'gestor');                         // cadastros da filial, ajustes e estornos
const operacao = permitir('admin', 'gestor', 'tecnico');            // entregas, estoque, registros
const cadastroPessoal = permitir('admin', 'gestor', 'tecnico', 'saude'); // ver ficha / QR do funcionário
const saude = permitir('admin', 'saude');                           // ASOs (dado de saúde, LGPD)

// Rotas públicas
routes.get('/ping', (req, res) => res.json({ message: 'pong' }));
routes.post('/auth/login', AuthController.login);
routes.post('/auth/esqueci', AuthController.esqueciSenha);
routes.post('/auth/redefinir', AuthController.redefinirSenha);
routes.get('/verificar/:codigo', VerificacaoController.verificar);
routes.get('/fds/:codigo', ProdutoQuimicoController.publico);             // QR do local de uso/armazenamento
routes.get('/fds/:codigo/pdf', ProdutoQuimicoController.publicoPdf);

// Daqui para baixo, tudo exige "Authorization: Bearer <token>".
// Sem perfil explícito = qualquer usuário logado (somente leitura, filtrada pelas suas filiais).
routes.use(autenticar);

// Conta logada
routes.get('/auth/me', AuthController.me);
routes.post('/auth/senha', AuthController.trocarSenha);
routes.put('/auth/foto', AuthController.trocarFoto);
routes.delete('/auth/foto', AuthController.removerFoto);
routes.put('/auth/favoritos', AuthController.favoritos);
routes.get('/opcoes', OpcaoController.index); // listas fixas dos formulários (tipos, motivos, situações)

// Usuários e auditoria (matriz)
routes.get('/usuarios', matriz, UsuarioController.index);
routes.post('/usuarios', matriz, UsuarioController.create);
routes.put('/usuarios/:id', matriz, UsuarioController.update);
routes.post('/usuarios/:id/encerrar-sessoes', matriz, UsuarioController.encerrarSessoes);

// Avisos de vencimento por e-mail (1 mês de antecedência): admins + destinatários extras
routes.get('/avisos/destinatarios', matriz, AvisoController.destinatarios);
routes.post('/avisos/destinatarios', matriz, AvisoController.criarDestinatario);
routes.put('/avisos/destinatarios/:id', matriz, AvisoController.alterarDestinatario);
routes.get('/avisos/previa', matriz, AvisoController.previa);
routes.post('/avisos/enviar', matriz, AvisoController.enviar);
routes.get('/avisos/envios', matriz, AvisoController.envios);
routes.get('/auditoria', matriz, AuditoriaController.index);

// Estrutura
routes.get('/filiais', FilialController.index);
routes.get('/filiais/:id', FilialController.show);
routes.post('/filiais', matriz, FilialController.create);
routes.put('/filiais/:id', matriz, FilialController.update);

routes.get('/predios', PredioController.index);
routes.post('/predios', gestao, PredioController.create);
routes.put('/predios/:id', gestao, PredioController.update);

routes.get('/setores', SetorController.index);
routes.post('/setores', gestao, SetorController.create);
routes.put('/setores/:id', gestao, SetorController.update);

routes.get('/funcoes', FuncaoController.index);
routes.post('/funcoes', matriz, FuncaoController.create);
routes.put('/funcoes/:id', matriz, FuncaoController.update);

// Funcionários
routes.get('/funcionarios', FuncionarioController.index);
routes.post('/funcionarios', gestao, FuncionarioController.create);
routes.get('/funcionarios/qr/:token', operacao, FuncionarioController.buscarPorToken);
routes.post('/funcionarios/qr/:token/pin', operacao, FuncionarioController.cadastrarPinPorQr);
routes.get('/funcionarios/:id', FuncionarioController.show);
routes.put('/funcionarios/:id', gestao, FuncionarioController.update);
routes.get('/funcionarios/:id/lotacoes', FuncionarioController.lotacoes);
routes.get('/funcionarios/:id/qrcode', cadastroPessoal, FuncionarioController.qrcode);
routes.delete('/funcionarios/:id/pin', gestao, FuncionarioController.resetarPin);
routes.post('/funcionarios/:id/termo', gestao, FuncionarioController.registrarTermo);
routes.get('/funcionarios/:id/ficha-epi', FuncionarioController.fichaEpi);

// Catálogo de EPIs (matriz)
routes.get('/epis', EpiController.index);
routes.get('/epis/:id', EpiController.show);
routes.post('/epis', matriz, EpiController.create);
routes.put('/epis/:id', matriz, EpiController.update);
routes.post('/epis/:id/cas', matriz, EpiController.adicionarCa);
routes.post('/epis/:id/itens', matriz, EpiController.adicionarItem);
routes.put('/epi-itens/:id', matriz, EpiController.alterarItem);

// Estoque por filial
routes.get('/fornecedores', FornecedorController.index);
routes.post('/fornecedores', gestao, FornecedorController.create);
routes.put('/fornecedores/:id', gestao, FornecedorController.update);

routes.get('/estoque/saldos', EstoqueController.saldos);
routes.get('/estoque/disponivel', operacao, EstoqueController.disponivel);
routes.get('/estoque/lotes', EstoqueController.lotes);
routes.get('/estoque/movimentacoes', EstoqueController.movimentacoes);
routes.post('/estoque/entradas', operacao, EstoqueController.entrada);
routes.post('/estoque/descartes', operacao, EstoqueController.descarte);
routes.post('/estoque/ajustes', gestao, EstoqueController.ajuste);
routes.post('/estoque/movimentacoes/:id/estorno', gestao, EstoqueController.estornar);
routes.put('/estoque/minimos', gestao, EstoqueController.definirMinimo);

routes.get('/transferencias', TransferenciaController.index);
routes.post('/transferencias', operacao, TransferenciaController.enviar);
routes.post('/transferencias/:id/receber', operacao, TransferenciaController.receber);
routes.post('/transferencias/:id/cancelar', operacao, TransferenciaController.cancelar);

// Entregas
routes.get('/entregas', EntregaController.index);
routes.post('/entregas/qr', operacao, EntregaController.createPorQr);
routes.post('/entregas', gestao, EntregaController.create);
routes.post('/entregas/:id/estorno', gestao, EntregaController.estornar);
routes.get('/entregas/:id/foto', EntregaController.foto);

routes.get('/arquivos/:id', ArquivoController.show);

// Treinamentos: catálogo e exigências por função (matriz), turmas, presença e capacitações
routes.get('/treinamentos', TreinamentoController.index);
routes.get('/treinamentos/pendencias', CertificadoController.pendencias);
routes.post('/treinamentos', matriz, TreinamentoController.create);
routes.put('/treinamentos/:id', matriz, TreinamentoController.update);
routes.get('/funcoes/:id/treinamentos', TreinamentoController.exigidosDaFuncao);
routes.put('/funcoes/:id/treinamentos', matriz, TreinamentoController.definirExigidos);

routes.get('/turmas', TurmaController.index);
routes.get('/turmas/:id', TurmaController.show);
routes.post('/turmas', operacao, TurmaController.create);
routes.put('/turmas/:id', operacao, TurmaController.update);
routes.post('/turmas/:id/presencas', operacao, TurmaController.presencaQr);
routes.post('/turmas/:id/presencas/manual', gestao, TurmaController.presencaManual);
routes.post('/presencas/:id/anular', gestao, TurmaController.anularPresenca);
routes.post('/turmas/:id/cancelar', gestao, TurmaController.cancelar);
routes.post('/turmas/:id/encerrar', operacao, TurmaController.encerrar);
routes.get('/turmas/:id/lista-presenca', TurmaController.listaPresencaPdf);

routes.get('/certificados', CertificadoController.index);
routes.post('/certificados', operacao, CertificadoController.createExterno);
routes.post('/certificados/:id/anular', gestao, CertificadoController.anular);
routes.get('/certificados/:id/pdf', CertificadoController.pdf);

// ASOs (NR-7): detalhes e PDF só para saude/admin; os demais veem apenas apto/inapto e vencimento
routes.get('/asos', AsoController.index);
routes.get('/asos/pendencias', AsoController.pendencias);
routes.post('/asos', saude, AsoController.create);
routes.post('/asos/:id/anular', saude, AsoController.anular);
routes.get('/asos/:id/arquivo', saude, AsoController.arquivo);

// PGR da filial e ordens de serviço (NR-1)
routes.get('/pgrs', PgrController.index);
routes.get('/pgrs/:id', PgrController.show);
routes.get('/pgrs/:id/arquivo', PgrController.arquivo);
routes.post('/pgrs', operacao, PgrController.create);
routes.put('/pgrs/:id', operacao, PgrController.update);
routes.post('/pgrs/:id/grupos', operacao, PgrController.adicionarGrupos);
routes.put('/pgr-grupos/:id', operacao, PgrController.alterarGrupo);
routes.delete('/pgr-grupos/:id', operacao, PgrController.removerGrupo);
routes.post('/pgrs/:id/publicar', operacao, PgrController.publicar);
routes.post('/pgrs/:id/revisar', operacao, PgrController.revisar);

routes.get('/funcionarios/:id/ordem-servico', OrdemServicoController.doFuncionario);
routes.get('/ordens-servico/pendencias', OrdemServicoController.pendencias);
routes.post('/ordens-servico/ciencia', operacao, OrdemServicoController.cienciaQr);
routes.get('/ordens-servico/:id/pdf', OrdemServicoController.pdf);
routes.post('/ordens-servico/:id/ciencias/manual', gestao, OrdemServicoController.cienciaManual);
routes.post('/os-ciencias/:id/anular', gestao, OrdemServicoController.anularCiencia);

// PPCI por prédio: projeto aprovado, alvará, equipamentos com QR, manutenções e inspeção mensal
routes.get('/ppcis', PpciController.index);
routes.get('/ppcis/:id', PpciController.show);
routes.get('/ppcis/:id/arquivo', PpciController.arquivo);
routes.post('/ppcis', operacao, PpciController.create);
routes.post('/ppcis/:id/anular', gestao, PpciController.anular);
routes.get('/alvaras', PpciController.alvaras);
routes.get('/alvaras/:id/arquivo', PpciController.arquivoAlvara);
routes.post('/alvaras', operacao, PpciController.criarAlvara);
routes.post('/alvaras/:id/anular', gestao, PpciController.anularAlvara);
routes.get('/predios/:id/ppci', PpciController.painelDoPredio);
routes.get('/ppci/pendencias', PpciController.pendencias);

routes.get('/equipamentos-incendio', EquipamentoIncendioController.index);
routes.get('/equipamentos-incendio/qr/:token', operacao, EquipamentoIncendioController.buscarPorToken);
routes.post('/equipamentos-incendio/inspecao', operacao, EquipamentoIncendioController.inspecaoQr);
routes.post('/equipamentos-incendio', operacao, EquipamentoIncendioController.create);
routes.get('/equipamentos-incendio/:id', EquipamentoIncendioController.show);
routes.put('/equipamentos-incendio/:id', operacao, EquipamentoIncendioController.update);
routes.get('/equipamentos-incendio/:id/qrcode', operacao, EquipamentoIncendioController.qrcode);
routes.post('/equipamentos-incendio/:id/inspecoes', operacao, EquipamentoIncendioController.inspecaoManual);
routes.post('/equipamentos-incendio/:id/manutencoes', operacao, EquipamentoIncendioController.manutencao);
routes.post('/equipamento-manutencoes/:id/anular', gestao, EquipamentoIncendioController.anularManutencao);
routes.post('/equipamento-inspecoes/:id/anular', gestao, EquipamentoIncendioController.anularInspecao);

// Painel de conformidade e relatórios (PDF/Excel com código de verificação; ?data_base= para "como estava")
routes.get('/painel/conformidade', RelatorioController.painel);
routes.get('/relatorios-emitidos', RelatorioController.emitidos);
routes.get('/relatorios/:tipo/dados', RelatorioController.dados);
routes.get('/relatorios/:tipo', RelatorioController.emitir);

// Integridade: fechamento mensal por filial e cadeia de hash da auditoria
routes.get('/fechamentos', FechamentoController.index);
routes.post('/fechamentos', gestao, FechamentoController.create);
routes.get('/fechamentos/:id', FechamentoController.show);
routes.get('/fechamentos/:id/conferencia', FechamentoController.conferencia);
routes.get('/auditoria/integridade', matriz, FechamentoController.integridade);

// Ocorrências: acidentes, doença ocupacional, incidentes e quase-acidentes, com CAT, investigação e indicadores (NBR 14280)
routes.get('/ocorrencias', OcorrenciaController.index);
routes.get('/ocorrencias/pendencias', OcorrenciaController.pendencias);
routes.get('/ocorrencias/indicadores', OcorrenciaController.indicadores);
routes.post('/ocorrencias', cadastroPessoal, OcorrenciaController.create);
routes.get('/ocorrencias/:id', OcorrenciaController.show);
routes.put('/ocorrencias/:id', operacao, OcorrenciaController.update);
routes.get('/ocorrencias/:id/pdf', OcorrenciaController.pdf);
routes.post('/ocorrencias/:id/vitimas', cadastroPessoal, OcorrenciaController.adicionarVitima);
routes.post('/ocorrencias/:id/testemunhas', cadastroPessoal, OcorrenciaController.adicionarTestemunha);
routes.put('/ocorrencias/:id/investigacao', operacao, OcorrenciaController.salvarInvestigacao);
routes.post('/ocorrencias/:id/concluir', operacao, OcorrenciaController.concluir);
routes.post('/ocorrencias/:id/cancelar', gestao, OcorrenciaController.cancelar);
routes.post('/ocorrencias/:id/anexos', cadastroPessoal, OcorrenciaController.anexar);
routes.get('/ocorrencia-anexos/:id', OcorrenciaController.anexo);
routes.put('/ocorrencia-vitimas/:id', cadastroPessoal, OcorrenciaController.alterarVitima);
routes.post('/ocorrencia-vitimas/:id/cats', cadastroPessoal, OcorrenciaController.registrarCat);
routes.post('/cats/:id/anular', gestao, OcorrenciaController.anularCat);
routes.get('/cats/:id/arquivo', OcorrenciaController.arquivoCat);
// Plano de ação (NR-1): origem, responsável, prazo, andamento, conclusão com evidência e verificação de eficácia
routes.get('/acoes', AcaoController.index);
routes.get('/acoes/minhas', AcaoController.minhas);
routes.get('/acoes/pendencias', AcaoController.pendencias);
routes.post('/acoes', operacao, AcaoController.create);
routes.get('/acoes/:id', AcaoController.show);
routes.put('/acoes/:id', operacao, AcaoController.update);
routes.post('/acoes/:id/andamento', AcaoController.andamento);           // responsável ou equipe (conferido no controller)
routes.post('/acoes/:id/concluir', AcaoController.concluir);             // responsável ou equipe
routes.post('/acoes/:id/verificar', operacao, AcaoController.verificar);
routes.post('/acoes/:id/prazo', gestao, AcaoController.reprogramar);
routes.post('/acoes/:id/cancelar', gestao, AcaoController.cancelar);
routes.get('/acao-registros/:id/arquivo', AcaoController.arquivo);

// Permissão de trabalho (NR-35, NR-33, trabalho a quente, NR-10): confere treinamento e ASO, assinatura por crachá
routes.get('/permissoes-trabalho', PermissaoTrabalhoController.index);
routes.get('/permissoes-trabalho/pendencias', PermissaoTrabalhoController.pendencias);
routes.get('/permissoes-trabalho/exigencias', PermissaoTrabalhoController.exigencias);
routes.put('/permissoes-trabalho/exigencias', matriz, PermissaoTrabalhoController.definirExigencias);
routes.post('/permissoes-trabalho/conferir', operacao, PermissaoTrabalhoController.conferir);
routes.post('/permissoes-trabalho', operacao, PermissaoTrabalhoController.create);
routes.get('/permissoes-trabalho/:id', PermissaoTrabalhoController.show);
routes.get('/permissoes-trabalho/:id/pdf', PermissaoTrabalhoController.pdf);
routes.post('/permissoes-trabalho/:id/assinar', operacao, PermissaoTrabalhoController.assinar);
routes.post('/permissoes-trabalho/:id/medicoes', operacao, PermissaoTrabalhoController.medicao);
routes.post('/permissoes-trabalho/:id/encerrar', operacao, PermissaoTrabalhoController.encerrar);
routes.post('/permissoes-trabalho/:id/cancelar', operacao, PermissaoTrabalhoController.cancelar);
routes.post('/pt-participantes/:id/assinatura-manual', operacao, PermissaoTrabalhoController.assinaturaManual); // funcionário: só gestão (no controller)

// Terceirizadas (NR-1, 1.5.8): empresas, contratos por filial, trabalhadores, documentos e consulta de acesso
routes.get('/terceiros/empresas', TerceiroController.empresas);
routes.post('/terceiros/empresas', operacao, TerceiroController.criarEmpresa);
routes.get('/terceiros/empresas/:id', TerceiroController.empresa);
routes.put('/terceiros/empresas/:id', operacao, TerceiroController.alterarEmpresa);
routes.get('/terceiros/contratos', TerceiroController.contratos);
routes.post('/terceiros/contratos', operacao, TerceiroController.criarContrato);
routes.put('/terceiros/contratos/:id', operacao, TerceiroController.alterarContrato);
routes.post('/terceiros/contratos/:id/encerrar', gestao, TerceiroController.encerrarContrato);
routes.post('/terceiros/contratos/:id/alocacoes', operacao, TerceiroController.alocar);
routes.post('/terceiro-alocacoes/:id/encerrar', operacao, TerceiroController.desalocar);
routes.get('/terceiros/trabalhadores', TerceiroController.trabalhadores);
routes.post('/terceiros/trabalhadores', operacao, TerceiroController.criarTrabalhador);
routes.put('/terceiros/trabalhadores/:id', operacao, TerceiroController.alterarTrabalhador);
routes.post('/terceiros/documentos', cadastroPessoal, TerceiroController.registrarDocumento);
routes.post('/terceiro-documentos/:id/anular', gestao, TerceiroController.anularDocumento);
routes.get('/terceiro-documentos/:id/arquivo', TerceiroController.arquivo);
routes.get('/terceiros/pendencias', TerceiroController.pendencias);
routes.get('/terceiros/acesso', TerceiroController.acesso);

// CIPA (NR-5): dimensionamento, mandatos, membros, eleição, reuniões e estabilidade
routes.get('/cipa/dimensionamento', CipaController.dimensionamento);
routes.get('/cipa/pendencias', CipaController.pendencias);
routes.get('/cipa/estabilidades', CipaController.estabilidades);
routes.get('/cipa/mandatos', CipaController.mandatos);
routes.post('/cipa/mandatos', gestao, CipaController.criarMandato);
routes.get('/cipa/mandatos/:id', CipaController.mandato);
routes.post('/cipa/mandatos/:id/membros', gestao, CipaController.adicionarMembro);
routes.post('/cipa/mandatos/:id/eleicao', gestao, CipaController.criarEleicao);
routes.post('/cipa/mandatos/:id/reunioes', operacao, CipaController.registrarReuniao);
routes.put('/cipa-membros/:id', gestao, CipaController.definirCargo);
routes.post('/cipa-membros/:id/saida', gestao, CipaController.saidaMembro);
routes.post('/cipa/eleicoes/:id/candidatos', operacao, CipaController.inscreverCandidato);
routes.post('/cipa/eleicoes/:id/apuracao', gestao, CipaController.apurar);
routes.post('/cipa-reunioes/:id/anular', gestao, CipaController.anularReuniao);

// DDS (diálogo diário de segurança): temas, registro, presença pelo crachá, metas e indicadores
routes.get('/campanhas/vigentes', CampanhaController.vigentes);
routes.get('/campanhas', gestao, CampanhaController.index);
routes.post('/campanhas', gestao, CampanhaController.create);
routes.put('/campanhas/:id', gestao, CampanhaController.update);

routes.get('/dds/temas', DdsController.temas);
routes.post('/dds/temas', operacao, DdsController.criarTema);
routes.put('/dds/temas/:id', operacao, DdsController.alterarTema);
routes.get('/dds/metas', DdsController.metas);
routes.put('/dds/metas', gestao, DdsController.definirMeta);
routes.get('/dds/pendencias', DdsController.pendencias);
routes.get('/dds/indicadores', DdsController.indicadores);
routes.get('/dds', DdsController.index);
routes.post('/dds', operacao, DdsController.create);
routes.get('/dds/:id', DdsController.show);
routes.get('/dds/:id/pdf', DdsController.pdf);
routes.post('/dds/:id/presencas', operacao, DdsController.presencaQr);
routes.post('/dds/:id/presencas/manual', gestao, DdsController.presencaManual);
routes.post('/dds/:id/encerrar', operacao, DdsController.encerrar);
routes.post('/dds/:id/cancelar', gestao, DdsController.cancelar);
routes.post('/dds-presencas/:id/anular', gestao, DdsController.anularPresenca);

// SESMT (NR-4): dimensionamento pelo Anexo II, serviços, filiais atendidas, profissionais e registro no gov.br
routes.get('/sesmt/dimensionamento', SesmtController.dimensionamento);
routes.get('/sesmt/pendencias', SesmtController.pendencias);
routes.get('/sesmt/servicos', SesmtController.servicos);
routes.post('/sesmt/servicos', matriz, SesmtController.criarServico);
routes.get('/sesmt/servicos/:id', SesmtController.servico);
routes.put('/sesmt/servicos/:id', matriz, SesmtController.alterarServico);
routes.post('/sesmt/servicos/:id/filiais', matriz, SesmtController.atenderFilial);
routes.post('/sesmt/servicos/:id/profissionais', matriz, SesmtController.adicionarProfissional);
routes.post('/sesmt/servicos/:id/registro', matriz, SesmtController.registrar);
routes.post('/sesmt-servico-filiais/:id/encerrar', matriz, SesmtController.encerrarAtendimento);
routes.put('/sesmt-profissionais/:id', matriz, SesmtController.alterarProfissional);
routes.post('/sesmt-profissionais/:id/saida', matriz, SesmtController.saidaProfissional);

// Laudos: LTCAT, insalubridade (NR-15) e periculosidade (NR-16), com conclusões por setor + função e os adicionais
routes.get('/laudos', LaudoController.index);
routes.get('/laudos/pendencias', LaudoController.pendencias);
routes.get('/laudos/adicionais', LaudoController.adicionais);
routes.post('/laudos', operacao, LaudoController.create);
routes.get('/laudos/:id', LaudoController.show);
routes.get('/laudos/:id/arquivo', LaudoController.arquivo);
routes.post('/laudos/:id/anular', gestao, LaudoController.anular);
routes.get('/funcionarios/:id/adicionais', LaudoController.doFuncionario);

// NR-13: caldeiras, vasos de pressão, tubulações e tanques, com inspeções de segurança e prazos (com e sem SPIE)
routes.get('/nr13/equipamentos', Nr13Controller.index);
routes.get('/nr13/pendencias', Nr13Controller.pendencias);
routes.post('/nr13/equipamentos', operacao, Nr13Controller.create);
routes.get('/nr13/equipamentos/:id', Nr13Controller.show);
routes.put('/nr13/equipamentos/:id', operacao, Nr13Controller.update);
routes.post('/nr13/equipamentos/:id/inspecoes', operacao, Nr13Controller.inspecao);
routes.post('/nr13-inspecoes/:id/anular', gestao, Nr13Controller.anular);
routes.get('/nr13-inspecoes/:id/arquivo', Nr13Controller.arquivo);

// Inspeções configuráveis (checklists): modelos, rotinas, inspeções feitas e pendências
routes.get('/inspecoes/modelos', ChecklistController.modelos);
routes.post('/inspecoes/modelos', gestao, ChecklistController.criarModelo);
routes.get('/inspecoes/modelos/:id', ChecklistController.modelo);
routes.put('/inspecoes/modelos/:id', gestao, ChecklistController.alterarModelo);
routes.get('/inspecoes/rotinas', ChecklistController.rotinas);
routes.post('/inspecoes/rotinas', gestao, ChecklistController.criarRotina);
routes.put('/inspecoes/rotinas/:id', gestao, ChecklistController.alterarRotina);
routes.get('/inspecoes/pendencias', ChecklistController.pendencias);
routes.get('/inspecoes', ChecklistController.index);
routes.post('/inspecoes', operacao, ChecklistController.create);
routes.get('/inspecoes/:id', ChecklistController.show);
routes.post('/inspecoes/:id/anular', gestao, ChecklistController.anular);
routes.get('/inspecoes/:id/fotos/:item', ChecklistController.foto);

// Brigada de incêndio e simulados
routes.get('/brigadas', BrigadaController.index);
routes.get('/brigadas/pendencias', BrigadaController.pendencias);
routes.post('/brigadas', gestao, BrigadaController.create);
routes.get('/brigadas/:id', BrigadaController.show);
routes.put('/brigadas/:id', gestao, BrigadaController.update);
routes.get('/brigadas/:id/plano', BrigadaController.plano);
routes.post('/brigadas/:id/membros', gestao, BrigadaController.incluirMembro);
routes.post('/brigada-membros/:id/saida', gestao, BrigadaController.saida);
routes.post('/brigadas/:id/simulados', operacao, BrigadaController.simulado);
routes.post('/brigada-simulados/:id/anular', gestao, BrigadaController.anular);
routes.get('/brigada-simulados/:id/arquivo', BrigadaController.arquivoSimulado);

// Produtos químicos (NR-26): catálogo com classificação GHS, FDS e locais por filial
routes.get('/produtos-quimicos', ProdutoQuimicoController.index);
routes.get('/produtos-quimicos/pendencias', ProdutoQuimicoController.pendencias);
routes.get('/produtos-quimicos/locais', ProdutoQuimicoController.locais);
routes.post('/produtos-quimicos/locais', operacao, ProdutoQuimicoController.criarLocal);
routes.put('/produtos-quimicos/locais/:id', operacao, ProdutoQuimicoController.alterarLocal);
routes.post('/produtos-quimicos', gestao, ProdutoQuimicoController.create);
routes.get('/produtos-quimicos/:id', ProdutoQuimicoController.show);
routes.put('/produtos-quimicos/:id', gestao, ProdutoQuimicoController.update);
routes.post('/produtos-quimicos/:id/fds', operacao, ProdutoQuimicoController.incluirFds);
routes.post('/produto-fds/:id/anular', gestao, ProdutoQuimicoController.anularFds);
routes.get('/produto-fds/:id/arquivo', ProdutoQuimicoController.arquivoFds);

// eSocial SST: S-2210, S-2220 e S-2240 (XML para o software de envio) e acompanhamento dos retornos
routes.get('/esocial/config/:filial_id', EsocialController.config);
routes.put('/esocial/config/:filial_id', gestao, EsocialController.salvarConfig);
routes.get('/esocial/pendencias', EsocialController.pendencias);
routes.get('/esocial/eventos', EsocialController.index);
routes.post('/esocial/eventos', permitir('admin', 'gestor', 'tecnico', 'saude'), EsocialController.gerar);
routes.get('/esocial/eventos/:id', EsocialController.show);
routes.get('/esocial/eventos/:id/xml', EsocialController.baixarXml);
routes.post('/esocial/eventos/:id/retorno', permitir('admin', 'gestor', 'tecnico', 'saude'), EsocialController.retorno);

// Horas trabalhadas por filial e mês (base da taxa de frequência e de gravidade das ocorrências)
routes.get('/horas-trabalhadas', OcorrenciaController.horas);
routes.put('/horas-trabalhadas', gestao, OcorrenciaController.definirHoras);

module.exports = routes;
