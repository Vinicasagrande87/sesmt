// Peças comuns: carregar dados, semáforo, mensagens e botões de relatório
import { useEffect, useState } from 'react';
import { api, query } from '../api';
import { COR_ROTULO } from '../formato';

// Carrega da API quando o caminho muda; devolve { dados, erro, carregando, recarregar }
export function useApi(caminho) {
  const [estado, setEstado] = useState({ dados: null, erro: null, carregando: true });
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    if (!caminho) return undefined;
    let vivo = true;
    setEstado((e) => ({ ...e, carregando: true, erro: null }));
    api.get(caminho)
      .then((dados) => vivo && setEstado({ dados, erro: null, carregando: false }))
      .catch((erro) => vivo && setEstado({ dados: null, erro, carregando: false }));
    return () => { vivo = false; };
  }, [caminho, versao]);
  return { ...estado, recarregar: () => setVersao((v) => v + 1) };
}

export function Semaforo({ cor, texto }) {
  return <span className={`semaforo ${cor}`} title={COR_ROTULO[cor]}>{texto ?? COR_ROTULO[cor]}</span>;
}

export function Estado({ carregando, erro, children }) {
  if (erro) return <p className="erro" role="alert">{erro.message}</p>;
  if (carregando) return <p className="sutil">Carregando…</p>;
  return children;
}

// Baixa o relatório oficial (PDF ou Excel): fica registrado com código de verificação
export function BotoesRelatorio({ tipo, params }) {
  const [msg, setMsg] = useState('');
  async function baixar(formato) {
    setMsg('Gerando…');
    try {
      const r = await api.baixar(`/relatorios/${tipo}${query({ ...params, formato })}`, `relatorio-${tipo}.${formato}`);
      setMsg(r.codigo ? `Emitido — código de verificação ${r.codigo}` : '');
    } catch (e) {
      setMsg(e.message);
    }
  }
  return (
    <div className="botoes-relatorio">
      <button className="secundario" onClick={() => baixar('pdf')}>PDF</button>
      <button className="secundario" onClick={() => baixar('xlsx')}>Excel</button>
      {msg && <span className="sutil">{msg}</span>}
    </div>
  );
}
