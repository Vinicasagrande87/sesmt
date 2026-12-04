// Formatação para a tela (datas no padrão brasileiro, data de hoje no fuso local)
export const hojeLocal = () => new Date().toLocaleDateString('en-CA');

export function formatarData(v) {
  if (!v) return '';
  const s = String(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s.split('-').reverse().join('/');
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString('pt-BR');
}

export function formatarCelula(valor, tipo) {
  if (valor === null || valor === undefined || valor === '') return '—';
  if (tipo === 'data') return formatarData(valor);
  if (typeof valor === 'boolean') return valor ? 'Sim' : 'Não';
  return String(valor);
}

export const COR_ROTULO = { verde: 'Em dia', amarelo: 'Atenção', vermelho: 'Crítico', cinza: 'Sem dados' };
