// Sessão: usuário logado, filial escolhida e data-base ("como estava em"), compartilhados por todas as telas.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, token, quandoExpirar } from './api';

const Contexto = createContext(null);
const CHAVE_FILIAL = 'sesmt.filial';

export function SessaoProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [carregando, setCarregando] = useState(!!token.ler());
  const [opcoes, setOpcoes] = useState(null);
  const [filialId, setFilialIdEstado] = useState('');
  const [dataBase, setDataBase] = useState('');

  const sair = useCallback(() => {
    token.apagar();
    setUsuario(null);
    setOpcoes(null);
  }, []);

  useEffect(() => { quandoExpirar(sair); }, [sair]);

  // Ao abrir com token salvo: confere quem é
  useEffect(() => {
    if (!token.ler()) return;
    api.get('/auth/me').then(setUsuario).catch(sair).finally(() => setCarregando(false));
  }, [sair]);

  useEffect(() => {
    if (usuario && !opcoes) api.get('/opcoes').then(setOpcoes).catch(() => {});
  }, [usuario, opcoes]);

  // Filial salva que o usuário não enxerga mais: volta para "todas" (ou a única)
  useEffect(() => {
    if (!usuario) return;
    const ids = usuario.filiais.map((f) => String(f.id));
    if (filialId && !ids.includes(filialId)) setFilialId(ids.length === 1 ? ids[0] : '');
    else if (!filialId && ids.length === 1) setFilialId(ids[0]);
  }, [usuario]); // eslint-disable-line react-hooks/exhaustive-deps

  function setFilialId(id) {
    setFilialIdEstado(id);
    localStorage.setItem(CHAVE_FILIAL, id);
  }

  async function entrar(email, senha) {
    const r = await api.post('/auth/login', { email, senha });
    token.gravar(r.token);
    setUsuario(r.usuario);
  }

  // Muda campos do usuário logado sem recarregar (ex.: foto)
  const atualizarUsuario = useCallback((campos) => setUsuario((u) => (u ? { ...u, ...campos } : u)), []);

  // Favoritos da barra lateral: muda na hora e grava no servidor (volta atrás se falhar)
  const favoritos = (usuario && Array.isArray(usuario.favoritos)) ? usuario.favoritos : ['epi'];
  async function alternarFavorito(chave) {
    const antes = favoritos;
    const depois = antes.includes(chave) ? antes.filter((f) => f !== chave) : [...antes, chave];
    atualizarUsuario({ favoritos: depois });
    try {
      await api.put('/auth/favoritos', { favoritos: depois });
    } catch (e) {
      atualizarUsuario({ favoritos: antes });
      throw e;
    }
  }

  const valor = useMemo(() => ({
    usuario, carregando, opcoes, entrar, sair, atualizarUsuario, favoritos, alternarFavorito, filialId, setFilialId, dataBase, setDataBase,
    rotulo: (situacao) => (opcoes && opcoes.situacoes && opcoes.situacoes[situacao]) || situacao
  }), [usuario, carregando, opcoes, filialId, dataBase, sair]); // eslint-disable-line react-hooks/exhaustive-deps

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useSessao = () => useContext(Contexto);
