# API do SESMT: lista de rotas

> Gerado por `npm run api:rotas` a partir de `src/routes.js`. Não edite à mão.

São 317 rotas. O front chama todas com o prefixo `/api` (ex.: `GET /api/funcionarios`); sem o prefixo elas também funcionam, para as páginas de celular antigas.

## Combinados para o front

- **Login:** `POST /api/auth/login { email, senha }` devolve `{ token, usuario }`. As outras rotas exigem `Authorization: Bearer <token>`.
- **Quem está logado:** `GET /api/auth/me` devolve o perfil e as filiais em que a pessoa atua. Administrador vê todas as filiais.
- **Erros:** sempre em JSON, no formato `{ "error": "mensagem para mostrar ao usuário" }`, às vezes com campos extras.
  - `400`: dado inválido;
  - `401`: sem login ou sessão expirada (voltar à tela de login);
  - `403`: perfil ou filial sem acesso;
  - `404`: não encontrado;
  - `409`: conflito com a regra (ex.: CA vencido, registro duplicado);
  - `429`: muitas tentativas (o cabeçalho `Retry-After` traz os segundos de espera).
- **Listas e paginação:** as listas devolvem um array.
  - Nas listas grandes (funcionários, entregas, movimentações, auditoria, ocorrências, ações, permissões, DDS e relatórios emitidos), `?pagina=1&por_pagina=50` pagina o resultado, com máximo de 500 por página.
  - O total vem no cabeçalho `X-Total-Count`.
  - Sem `?pagina`, a resposta é a mesma de antes.
- **Listas dos formulários:** `GET /api/opcoes` traz tipos, motivos, situações e os rótulos de cada um.
- **Datas:** `AAAA-MM-DD`. Data e hora vêm em ISO 8601 (UTC).
- **Arquivos enviados** (fotos, PDFs): vão no JSON como *data URL* em base64 (`data:application/pdf;base64,...`), até 15 MB.
- **PDFs e planilhas baixados:** o nome do arquivo vem no cabeçalho `Content-Disposition`.
- **Telas:** o React fica em `/app`; em desenvolvimento, o Vite repassa `/api` para a API.
- **Quem pode:** `qualquer perfil logado` só enxerga as filiais da pessoa (o filtro é feito na API). Algumas rotas ainda conferem regras extras no controller, por exemplo o responsável pela ação.

## Rotas públicas

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/ping` | público |  |
| POST | `/api/auth/login` | público |  |
| POST | `/api/auth/esqueci` | público |  |
| POST | `/api/auth/redefinir` | público |  |
| GET | `/api/verificar/:codigo` | público |  |
| GET | `/api/fds/:codigo` | público | QR do local de uso/armazenamento |
| GET | `/api/fds/:codigo/pdf` | público |  |

## Conta logada

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/auth/me` | qualquer perfil logado |  |
| POST | `/api/auth/senha` | qualquer perfil logado |  |
| PUT | `/api/auth/foto` | qualquer perfil logado |  |
| DELETE | `/api/auth/foto` | qualquer perfil logado |  |
| PUT | `/api/auth/favoritos` | qualquer perfil logado |  |
| GET | `/api/opcoes` | qualquer perfil logado | listas fixas dos formulários (tipos, motivos, situações) |

## Usuários e auditoria (matriz)

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/usuarios` | admin |  |
| POST | `/api/usuarios` | admin |  |
| PUT | `/api/usuarios/:id` | admin |  |
| POST | `/api/usuarios/:id/encerrar-sessoes` | admin |  |

## Avisos de vencimento por e-mail (1 mês de antecedência): admins + destinatários extras

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/avisos/destinatarios` | admin |  |
| POST | `/api/avisos/destinatarios` | admin |  |
| PUT | `/api/avisos/destinatarios/:id` | admin |  |
| GET | `/api/avisos/previa` | admin |  |
| POST | `/api/avisos/enviar` | admin |  |
| GET | `/api/avisos/envios` | admin |  |
| GET | `/api/auditoria` | admin |  |

## Estrutura

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/filiais` | qualquer perfil logado |  |
| GET | `/api/filiais/:id` | qualquer perfil logado |  |
| POST | `/api/filiais` | admin |  |
| PUT | `/api/filiais/:id` | admin |  |
| GET | `/api/predios` | qualquer perfil logado |  |
| POST | `/api/predios` | admin, gestor |  |
| PUT | `/api/predios/:id` | admin, gestor |  |
| GET | `/api/setores` | qualquer perfil logado |  |
| POST | `/api/setores` | admin, gestor |  |
| PUT | `/api/setores/:id` | admin, gestor |  |
| GET | `/api/funcoes` | qualquer perfil logado |  |
| POST | `/api/funcoes` | admin |  |
| PUT | `/api/funcoes/:id` | admin |  |

## Funcionários

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/funcionarios` | qualquer perfil logado |  |
| POST | `/api/funcionarios` | admin, gestor |  |
| GET | `/api/funcionarios/qr/:token` | admin, gestor, tecnico |  |
| POST | `/api/funcionarios/qr/:token/pin` | admin, gestor, tecnico |  |
| GET | `/api/funcionarios/:id` | qualquer perfil logado |  |
| PUT | `/api/funcionarios/:id` | admin, gestor |  |
| GET | `/api/funcionarios/:id/lotacoes` | qualquer perfil logado |  |
| GET | `/api/funcionarios/:id/qrcode` | admin, gestor, tecnico, saude |  |
| DELETE | `/api/funcionarios/:id/pin` | admin, gestor |  |
| POST | `/api/funcionarios/:id/termo` | admin, gestor |  |
| GET | `/api/funcionarios/:id/ficha-epi` | qualquer perfil logado |  |

## Catálogo de EPIs (matriz)

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/epis` | qualquer perfil logado |  |
| GET | `/api/epis/:id` | qualquer perfil logado |  |
| POST | `/api/epis` | admin |  |
| PUT | `/api/epis/:id` | admin |  |
| POST | `/api/epis/:id/cas` | admin |  |
| POST | `/api/epis/:id/itens` | admin |  |
| PUT | `/api/epi-itens/:id` | admin |  |

## Estoque por filial

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/fornecedores` | qualquer perfil logado |  |
| POST | `/api/fornecedores` | admin, gestor |  |
| PUT | `/api/fornecedores/:id` | admin, gestor |  |
| GET | `/api/estoque/saldos` | qualquer perfil logado |  |
| GET | `/api/estoque/disponivel` | admin, gestor, tecnico |  |
| GET | `/api/estoque/lotes` | qualquer perfil logado |  |
| GET | `/api/estoque/movimentacoes` | qualquer perfil logado |  |
| POST | `/api/estoque/entradas` | admin, gestor, tecnico |  |
| POST | `/api/estoque/descartes` | admin, gestor, tecnico |  |
| POST | `/api/estoque/ajustes` | admin, gestor |  |
| POST | `/api/estoque/movimentacoes/:id/estorno` | admin, gestor |  |
| PUT | `/api/estoque/minimos` | admin, gestor |  |
| GET | `/api/transferencias` | qualquer perfil logado |  |
| POST | `/api/transferencias` | admin, gestor, tecnico |  |
| POST | `/api/transferencias/:id/receber` | admin, gestor, tecnico |  |
| POST | `/api/transferencias/:id/cancelar` | admin, gestor, tecnico |  |

## Entregas

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/entregas` | qualquer perfil logado |  |
| POST | `/api/entregas/qr` | admin, gestor, tecnico |  |
| POST | `/api/entregas` | admin, gestor |  |
| POST | `/api/entregas/:id/estorno` | admin, gestor |  |
| GET | `/api/entregas/:id/foto` | qualquer perfil logado |  |
| GET | `/api/arquivos/:id` | qualquer perfil logado |  |

## Treinamentos: catálogo e exigências por função (matriz), turmas, presença e capacitações

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/treinamentos` | qualquer perfil logado |  |
| GET | `/api/treinamentos/pendencias` | qualquer perfil logado |  |
| POST | `/api/treinamentos` | admin |  |
| PUT | `/api/treinamentos/:id` | admin |  |
| GET | `/api/funcoes/:id/treinamentos` | qualquer perfil logado |  |
| PUT | `/api/funcoes/:id/treinamentos` | admin |  |
| GET | `/api/turmas` | qualquer perfil logado |  |
| GET | `/api/turmas/:id` | qualquer perfil logado |  |
| POST | `/api/turmas` | admin, gestor, tecnico |  |
| PUT | `/api/turmas/:id` | admin, gestor, tecnico |  |
| POST | `/api/turmas/:id/presencas` | admin, gestor, tecnico |  |
| POST | `/api/turmas/:id/presencas/manual` | admin, gestor |  |
| POST | `/api/presencas/:id/anular` | admin, gestor |  |
| POST | `/api/turmas/:id/cancelar` | admin, gestor |  |
| POST | `/api/turmas/:id/encerrar` | admin, gestor, tecnico |  |
| GET | `/api/turmas/:id/lista-presenca` | qualquer perfil logado |  |
| GET | `/api/certificados` | qualquer perfil logado |  |
| POST | `/api/certificados` | admin, gestor, tecnico |  |
| POST | `/api/certificados/:id/anular` | admin, gestor |  |
| GET | `/api/certificados/:id/pdf` | qualquer perfil logado |  |

## ASOs (NR-7): detalhes e PDF só para saude/admin; os demais veem apenas apto/inapto e vencimento

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/asos` | qualquer perfil logado |  |
| GET | `/api/asos/pendencias` | qualquer perfil logado |  |
| POST | `/api/asos` | admin, saude |  |
| POST | `/api/asos/:id/anular` | admin, saude |  |
| GET | `/api/asos/:id/arquivo` | admin, saude |  |

## PGR da filial e ordens de serviço (NR-1)

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/pgrs` | qualquer perfil logado |  |
| GET | `/api/pgrs/:id` | qualquer perfil logado |  |
| GET | `/api/pgrs/:id/arquivo` | qualquer perfil logado |  |
| POST | `/api/pgrs` | admin, gestor, tecnico |  |
| PUT | `/api/pgrs/:id` | admin, gestor, tecnico |  |
| POST | `/api/pgrs/:id/grupos` | admin, gestor, tecnico |  |
| PUT | `/api/pgr-grupos/:id` | admin, gestor, tecnico |  |
| DELETE | `/api/pgr-grupos/:id` | admin, gestor, tecnico |  |
| POST | `/api/pgrs/:id/publicar` | admin, gestor, tecnico |  |
| POST | `/api/pgrs/:id/revisar` | admin, gestor, tecnico |  |
| GET | `/api/funcionarios/:id/ordem-servico` | qualquer perfil logado |  |
| GET | `/api/ordens-servico/pendencias` | qualquer perfil logado |  |
| POST | `/api/ordens-servico/ciencia` | admin, gestor, tecnico |  |
| GET | `/api/ordens-servico/:id/pdf` | qualquer perfil logado |  |
| POST | `/api/ordens-servico/:id/ciencias/manual` | admin, gestor |  |
| POST | `/api/os-ciencias/:id/anular` | admin, gestor |  |

## PPCI por prédio: projeto aprovado, alvará, equipamentos com QR, manutenções e inspeção mensal

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/ppcis` | qualquer perfil logado |  |
| GET | `/api/ppcis/:id` | qualquer perfil logado |  |
| GET | `/api/ppcis/:id/arquivo` | qualquer perfil logado |  |
| POST | `/api/ppcis` | admin, gestor, tecnico |  |
| POST | `/api/ppcis/:id/anular` | admin, gestor |  |
| GET | `/api/alvaras` | qualquer perfil logado |  |
| GET | `/api/alvaras/:id/arquivo` | qualquer perfil logado |  |
| POST | `/api/alvaras` | admin, gestor, tecnico |  |
| POST | `/api/alvaras/:id/anular` | admin, gestor |  |
| GET | `/api/predios/:id/ppci` | qualquer perfil logado |  |
| GET | `/api/ppci/pendencias` | qualquer perfil logado |  |
| GET | `/api/equipamentos-incendio` | qualquer perfil logado |  |
| GET | `/api/equipamentos-incendio/qr/:token` | admin, gestor, tecnico |  |
| POST | `/api/equipamentos-incendio/inspecao` | admin, gestor, tecnico |  |
| POST | `/api/equipamentos-incendio` | admin, gestor, tecnico |  |
| GET | `/api/equipamentos-incendio/:id` | qualquer perfil logado |  |
| PUT | `/api/equipamentos-incendio/:id` | admin, gestor, tecnico |  |
| GET | `/api/equipamentos-incendio/:id/qrcode` | admin, gestor, tecnico |  |
| POST | `/api/equipamentos-incendio/:id/inspecoes` | admin, gestor, tecnico |  |
| POST | `/api/equipamentos-incendio/:id/manutencoes` | admin, gestor, tecnico |  |
| POST | `/api/equipamento-manutencoes/:id/anular` | admin, gestor |  |
| POST | `/api/equipamento-inspecoes/:id/anular` | admin, gestor |  |

## Painel de conformidade e relatórios (PDF/Excel com código de verificação; ?data_base= para "como estava")

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/painel/conformidade` | qualquer perfil logado |  |
| GET | `/api/relatorios-emitidos` | qualquer perfil logado |  |
| GET | `/api/relatorios/:tipo/dados` | qualquer perfil logado |  |
| GET | `/api/relatorios/:tipo` | qualquer perfil logado |  |

## Integridade: fechamento mensal por filial e cadeia de hash da auditoria

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/fechamentos` | qualquer perfil logado |  |
| POST | `/api/fechamentos` | admin, gestor |  |
| GET | `/api/fechamentos/:id` | qualquer perfil logado |  |
| GET | `/api/fechamentos/:id/conferencia` | qualquer perfil logado |  |
| GET | `/api/auditoria/integridade` | admin |  |

## Ocorrências: acidentes, doença ocupacional, incidentes e quase-acidentes, com CAT, investigação e indicadores (NBR 14280)

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/ocorrencias` | qualquer perfil logado |  |
| GET | `/api/ocorrencias/pendencias` | qualquer perfil logado |  |
| GET | `/api/ocorrencias/indicadores` | qualquer perfil logado |  |
| POST | `/api/ocorrencias` | admin, gestor, tecnico, saude |  |
| GET | `/api/ocorrencias/:id` | qualquer perfil logado |  |
| PUT | `/api/ocorrencias/:id` | admin, gestor, tecnico |  |
| GET | `/api/ocorrencias/:id/pdf` | qualquer perfil logado |  |
| POST | `/api/ocorrencias/:id/vitimas` | admin, gestor, tecnico, saude |  |
| POST | `/api/ocorrencias/:id/testemunhas` | admin, gestor, tecnico, saude |  |
| PUT | `/api/ocorrencias/:id/investigacao` | admin, gestor, tecnico |  |
| POST | `/api/ocorrencias/:id/concluir` | admin, gestor, tecnico |  |
| POST | `/api/ocorrencias/:id/cancelar` | admin, gestor |  |
| POST | `/api/ocorrencias/:id/anexos` | admin, gestor, tecnico, saude |  |
| GET | `/api/ocorrencia-anexos/:id` | qualquer perfil logado |  |
| PUT | `/api/ocorrencia-vitimas/:id` | admin, gestor, tecnico, saude |  |
| POST | `/api/ocorrencia-vitimas/:id/cats` | admin, gestor, tecnico, saude |  |
| POST | `/api/cats/:id/anular` | admin, gestor |  |
| GET | `/api/cats/:id/arquivo` | qualquer perfil logado |  |

## Plano de ação (NR-1): origem, responsável, prazo, andamento, conclusão com evidência e verificação de eficácia

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/acoes` | qualquer perfil logado |  |
| GET | `/api/acoes/minhas` | qualquer perfil logado |  |
| GET | `/api/acoes/pendencias` | qualquer perfil logado |  |
| POST | `/api/acoes` | admin, gestor, tecnico |  |
| GET | `/api/acoes/:id` | qualquer perfil logado |  |
| PUT | `/api/acoes/:id` | admin, gestor, tecnico |  |
| POST | `/api/acoes/:id/andamento` | qualquer perfil logado | responsável ou equipe (conferido no controller) |
| POST | `/api/acoes/:id/concluir` | qualquer perfil logado | responsável ou equipe |
| POST | `/api/acoes/:id/verificar` | admin, gestor, tecnico |  |
| POST | `/api/acoes/:id/prazo` | admin, gestor |  |
| POST | `/api/acoes/:id/cancelar` | admin, gestor |  |
| GET | `/api/acao-registros/:id/arquivo` | qualquer perfil logado |  |

## Permissão de trabalho (NR-35, NR-33, trabalho a quente, NR-10): confere treinamento e ASO, assinatura por crachá

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/permissoes-trabalho` | qualquer perfil logado |  |
| GET | `/api/permissoes-trabalho/pendencias` | qualquer perfil logado |  |
| GET | `/api/permissoes-trabalho/exigencias` | qualquer perfil logado |  |
| PUT | `/api/permissoes-trabalho/exigencias` | admin |  |
| POST | `/api/permissoes-trabalho/conferir` | admin, gestor, tecnico |  |
| POST | `/api/permissoes-trabalho` | admin, gestor, tecnico |  |
| GET | `/api/permissoes-trabalho/:id` | qualquer perfil logado |  |
| GET | `/api/permissoes-trabalho/:id/pdf` | qualquer perfil logado |  |
| POST | `/api/permissoes-trabalho/:id/assinar` | admin, gestor, tecnico |  |
| POST | `/api/permissoes-trabalho/:id/medicoes` | admin, gestor, tecnico |  |
| POST | `/api/permissoes-trabalho/:id/encerrar` | admin, gestor, tecnico |  |
| POST | `/api/permissoes-trabalho/:id/cancelar` | admin, gestor, tecnico |  |
| POST | `/api/pt-participantes/:id/assinatura-manual` | admin, gestor, tecnico | funcionário: só gestão (no controller) |

## Terceirizadas (NR-1, 1.5.8): empresas, contratos por filial, trabalhadores, documentos e consulta de acesso

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/terceiros/empresas` | qualquer perfil logado |  |
| POST | `/api/terceiros/empresas` | admin, gestor, tecnico |  |
| GET | `/api/terceiros/empresas/:id` | qualquer perfil logado |  |
| PUT | `/api/terceiros/empresas/:id` | admin, gestor, tecnico |  |
| GET | `/api/terceiros/contratos` | qualquer perfil logado |  |
| POST | `/api/terceiros/contratos` | admin, gestor, tecnico |  |
| PUT | `/api/terceiros/contratos/:id` | admin, gestor, tecnico |  |
| POST | `/api/terceiros/contratos/:id/encerrar` | admin, gestor |  |
| POST | `/api/terceiros/contratos/:id/alocacoes` | admin, gestor, tecnico |  |
| POST | `/api/terceiro-alocacoes/:id/encerrar` | admin, gestor, tecnico |  |
| GET | `/api/terceiros/trabalhadores` | qualquer perfil logado |  |
| POST | `/api/terceiros/trabalhadores` | admin, gestor, tecnico |  |
| PUT | `/api/terceiros/trabalhadores/:id` | admin, gestor, tecnico |  |
| POST | `/api/terceiros/documentos` | admin, gestor, tecnico, saude |  |
| POST | `/api/terceiro-documentos/:id/anular` | admin, gestor |  |
| GET | `/api/terceiro-documentos/:id/arquivo` | qualquer perfil logado |  |
| GET | `/api/terceiros/pendencias` | qualquer perfil logado |  |
| GET | `/api/terceiros/acesso` | qualquer perfil logado |  |

## CIPA (NR-5): dimensionamento, mandatos, membros, eleição, reuniões e estabilidade

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/cipa/dimensionamento` | qualquer perfil logado |  |
| GET | `/api/cipa/pendencias` | qualquer perfil logado |  |
| GET | `/api/cipa/estabilidades` | qualquer perfil logado |  |
| GET | `/api/cipa/mandatos` | qualquer perfil logado |  |
| POST | `/api/cipa/mandatos` | admin, gestor |  |
| GET | `/api/cipa/mandatos/:id` | qualquer perfil logado |  |
| POST | `/api/cipa/mandatos/:id/membros` | admin, gestor |  |
| POST | `/api/cipa/mandatos/:id/eleicao` | admin, gestor |  |
| POST | `/api/cipa/mandatos/:id/reunioes` | admin, gestor, tecnico |  |
| PUT | `/api/cipa-membros/:id` | admin, gestor |  |
| POST | `/api/cipa-membros/:id/saida` | admin, gestor |  |
| POST | `/api/cipa/eleicoes/:id/candidatos` | admin, gestor, tecnico |  |
| POST | `/api/cipa/eleicoes/:id/apuracao` | admin, gestor |  |
| POST | `/api/cipa-reunioes/:id/anular` | admin, gestor |  |

## DDS (diálogo diário de segurança): temas, registro, presença pelo crachá, metas e indicadores

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/campanhas/vigentes` | qualquer perfil logado |  |
| GET | `/api/campanhas` | admin, gestor |  |
| POST | `/api/campanhas` | admin, gestor |  |
| PUT | `/api/campanhas/:id` | admin, gestor |  |
| GET | `/api/dds/temas` | qualquer perfil logado |  |
| POST | `/api/dds/temas` | admin, gestor, tecnico |  |
| PUT | `/api/dds/temas/:id` | admin, gestor, tecnico |  |
| GET | `/api/dds/metas` | qualquer perfil logado |  |
| PUT | `/api/dds/metas` | admin, gestor |  |
| GET | `/api/dds/pendencias` | qualquer perfil logado |  |
| GET | `/api/dds/indicadores` | qualquer perfil logado |  |
| GET | `/api/dds` | qualquer perfil logado |  |
| POST | `/api/dds` | admin, gestor, tecnico |  |
| GET | `/api/dds/:id` | qualquer perfil logado |  |
| GET | `/api/dds/:id/pdf` | qualquer perfil logado |  |
| POST | `/api/dds/:id/presencas` | admin, gestor, tecnico |  |
| POST | `/api/dds/:id/presencas/manual` | admin, gestor |  |
| POST | `/api/dds/:id/encerrar` | admin, gestor, tecnico |  |
| POST | `/api/dds/:id/cancelar` | admin, gestor |  |
| POST | `/api/dds-presencas/:id/anular` | admin, gestor |  |

## SESMT (NR-4): dimensionamento pelo Anexo II, serviços, filiais atendidas, profissionais e registro no gov.br

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/sesmt/dimensionamento` | qualquer perfil logado |  |
| GET | `/api/sesmt/pendencias` | qualquer perfil logado |  |
| GET | `/api/sesmt/servicos` | qualquer perfil logado |  |
| POST | `/api/sesmt/servicos` | admin |  |
| GET | `/api/sesmt/servicos/:id` | qualquer perfil logado |  |
| PUT | `/api/sesmt/servicos/:id` | admin |  |
| POST | `/api/sesmt/servicos/:id/filiais` | admin |  |
| POST | `/api/sesmt/servicos/:id/profissionais` | admin |  |
| POST | `/api/sesmt/servicos/:id/registro` | admin |  |
| POST | `/api/sesmt-servico-filiais/:id/encerrar` | admin |  |
| PUT | `/api/sesmt-profissionais/:id` | admin |  |
| POST | `/api/sesmt-profissionais/:id/saida` | admin |  |

## Laudos: LTCAT, insalubridade (NR-15) e periculosidade (NR-16), com conclusões por setor + função e os adicionais

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/laudos` | qualquer perfil logado |  |
| GET | `/api/laudos/pendencias` | qualquer perfil logado |  |
| GET | `/api/laudos/adicionais` | qualquer perfil logado |  |
| POST | `/api/laudos` | admin, gestor, tecnico |  |
| GET | `/api/laudos/:id` | qualquer perfil logado |  |
| GET | `/api/laudos/:id/arquivo` | qualquer perfil logado |  |
| POST | `/api/laudos/:id/anular` | admin, gestor |  |
| GET | `/api/funcionarios/:id/adicionais` | qualquer perfil logado |  |

## NR-13: caldeiras, vasos de pressão, tubulações e tanques, com inspeções de segurança e prazos (com e sem SPIE)

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/nr13/equipamentos` | qualquer perfil logado |  |
| GET | `/api/nr13/pendencias` | qualquer perfil logado |  |
| POST | `/api/nr13/equipamentos` | admin, gestor, tecnico |  |
| GET | `/api/nr13/equipamentos/:id` | qualquer perfil logado |  |
| PUT | `/api/nr13/equipamentos/:id` | admin, gestor, tecnico |  |
| POST | `/api/nr13/equipamentos/:id/inspecoes` | admin, gestor, tecnico |  |
| POST | `/api/nr13-inspecoes/:id/anular` | admin, gestor |  |
| GET | `/api/nr13-inspecoes/:id/arquivo` | qualquer perfil logado |  |

## Inspeções configuráveis (checklists): modelos, rotinas, inspeções feitas e pendências

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/inspecoes/modelos` | qualquer perfil logado |  |
| POST | `/api/inspecoes/modelos` | admin, gestor |  |
| GET | `/api/inspecoes/modelos/:id` | qualquer perfil logado |  |
| PUT | `/api/inspecoes/modelos/:id` | admin, gestor |  |
| GET | `/api/inspecoes/rotinas` | qualquer perfil logado |  |
| POST | `/api/inspecoes/rotinas` | admin, gestor |  |
| PUT | `/api/inspecoes/rotinas/:id` | admin, gestor |  |
| GET | `/api/inspecoes/pendencias` | qualquer perfil logado |  |
| GET | `/api/inspecoes` | qualquer perfil logado |  |
| POST | `/api/inspecoes` | admin, gestor, tecnico |  |
| GET | `/api/inspecoes/:id` | qualquer perfil logado |  |
| POST | `/api/inspecoes/:id/anular` | admin, gestor |  |
| GET | `/api/inspecoes/:id/fotos/:item` | qualquer perfil logado |  |

## Brigada de incêndio e simulados

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/brigadas` | qualquer perfil logado |  |
| GET | `/api/brigadas/pendencias` | qualquer perfil logado |  |
| POST | `/api/brigadas` | admin, gestor |  |
| GET | `/api/brigadas/:id` | qualquer perfil logado |  |
| PUT | `/api/brigadas/:id` | admin, gestor |  |
| GET | `/api/brigadas/:id/plano` | qualquer perfil logado |  |
| POST | `/api/brigadas/:id/membros` | admin, gestor |  |
| POST | `/api/brigada-membros/:id/saida` | admin, gestor |  |
| POST | `/api/brigadas/:id/simulados` | admin, gestor, tecnico |  |
| POST | `/api/brigada-simulados/:id/anular` | admin, gestor |  |
| GET | `/api/brigada-simulados/:id/arquivo` | qualquer perfil logado |  |

## Produtos químicos (NR-26): catálogo com classificação GHS, FDS e locais por filial

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/produtos-quimicos` | qualquer perfil logado |  |
| GET | `/api/produtos-quimicos/pendencias` | qualquer perfil logado |  |
| GET | `/api/produtos-quimicos/locais` | qualquer perfil logado |  |
| POST | `/api/produtos-quimicos/locais` | admin, gestor, tecnico |  |
| PUT | `/api/produtos-quimicos/locais/:id` | admin, gestor, tecnico |  |
| POST | `/api/produtos-quimicos` | admin, gestor |  |
| GET | `/api/produtos-quimicos/:id` | qualquer perfil logado |  |
| PUT | `/api/produtos-quimicos/:id` | admin, gestor |  |
| POST | `/api/produtos-quimicos/:id/fds` | admin, gestor, tecnico |  |
| POST | `/api/produto-fds/:id/anular` | admin, gestor |  |
| GET | `/api/produto-fds/:id/arquivo` | qualquer perfil logado |  |

## eSocial SST: S-2210, S-2220 e S-2240 (XML para o software de envio) e acompanhamento dos retornos

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/esocial/config/:filial_id` | qualquer perfil logado |  |
| PUT | `/api/esocial/config/:filial_id` | admin, gestor |  |
| GET | `/api/esocial/pendencias` | qualquer perfil logado |  |
| GET | `/api/esocial/eventos` | qualquer perfil logado |  |
| POST | `/api/esocial/eventos` | admin, gestor, tecnico, saude |  |
| GET | `/api/esocial/eventos/:id` | qualquer perfil logado |  |
| GET | `/api/esocial/eventos/:id/xml` | qualquer perfil logado |  |
| POST | `/api/esocial/eventos/:id/retorno` | admin, gestor, tecnico, saude |  |

## Horas trabalhadas por filial e mês (base da taxa de frequência e de gravidade das ocorrências)

| Método | Rota | Quem pode | Observação |
|---|---|---|---|
| GET | `/api/horas-trabalhadas` | qualquer perfil logado |  |
| PUT | `/api/horas-trabalhadas` | admin, gestor |  |
