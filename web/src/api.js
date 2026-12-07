// Acesso à API: token no localStorage, erros com a mensagem do backend e downloads de arquivos.
const BASE = '/api';
const CHAVE_TOKEN = 'sesmt.token';

export const token = {
  ler: () => localStorage.getItem(CHAVE_TOKEN),
  gravar: (t) => localStorage.setItem(CHAVE_TOKEN, t),
  apagar: () => localStorage.removeItem(CHAVE_TOKEN)
};

let aoExpirar = () => {};
export const quandoExpirar = (fn) => { aoExpirar = fn; };

export class ErroApi extends Error {
  constructor(status, corpo) {
    super((corpo && corpo.error) || `Erro ${status}`);
    this.status = status;
    this.corpo = corpo;
  }
}

// Monta a query string sem os valores vazios
export function query(params = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') q.set(k, v);
  const s = q.toString();
  return s ? `?${s}` : '';
}

async function chamar(metodo, caminho, { corpo, bruto = false } = {}) {
  const headers = {};
  const t = token.ler();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (corpo !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(BASE + caminho, { method: metodo, headers, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
  if (res.status === 401 && t) aoExpirar();
  if (!res.ok) {
    let erro = null;
    try { erro = await res.json(); } catch { /* sem corpo */ }
    throw new ErroApi(res.status, erro);
  }
  if (bruto) return res;
  return res.status === 204 ? null : res.json();
}

// Listas dos campos de escolha (funcionários, setores...): guardadas até a próxima gravação
const cache = new Map();
const gravar = (metodo) => (c, corpo) => { cache.clear(); return chamar(metodo, c, { corpo }); };

export const api = {
  get: (c) => chamar('GET', c),
  post: gravar('POST'),
  put: gravar('PUT'),
  delete: gravar('DELETE'),
  lista(c) {
    if (!cache.has(c)) cache.set(c, chamar('GET', c).catch((e) => { cache.delete(c); throw e; }));
    return cache.get(c);
  },
  // Baixa um arquivo (PDF, Excel, XML) com o nome que o servidor mandou
  // Endereço local de um arquivo protegido (imagem que precisa do token)
  async urlObjeto(caminho) {
    const res = await chamar('GET', caminho, { bruto: true });
    return URL.createObjectURL(await res.blob());
  },
  async baixar(caminho, nomePadrao = 'arquivo') {
    const res = await chamar('GET', caminho, { bruto: true });
    const disp = res.headers.get('Content-Disposition') || '';
    const nome = (/filename="([^"]+)"/.exec(disp) || [])[1] || nomePadrao;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { nome, codigo: res.headers.get('X-Codigo-Verificacao') };
  }
};
