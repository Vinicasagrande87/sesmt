// Desenhos em traço dourado do painel lateral: um para cada área do sistema
const DESENHOS = {
  login: (
    <>
      <path d="M45 105 a55 55 0 0 1 110 0" />
      <path d="M28 105 h144" />
      <path d="M80 52 v-18 M100 47 v-20 M120 52 v-18" />
      <path d="M100 145 l40 14 v30 c0 28 -18 46 -40 56 c-22 -10 -40 -28 -40 -56 v-30 z" />
      <path d="M84 196 l12 12 l22 -24" />
    </>
  ),
  painel: (
    <>
      <path d="M100 20 l55 20 v45 c0 40 -25 65 -55 78 c-30 -13 -55 -38 -55 -78 v-45 z" />
      <path d="M82 112 v-28 M100 112 v-44 M118 112 v-20" />
      <circle cx="100" cy="200" r="13" />
      <circle cx="100" cy="200" r="4" className="cheio" />
      <path d="M58 245 h84" />
    </>
  ),
  epi: (
    <>
      <path d="M50 78 a50 50 0 0 1 100 0" />
      <path d="M34 78 h132" />
      <path d="M100 28 v50 M58 56 q42 14 84 0" />
      <ellipse cx="74" cy="132" rx="17" ry="12" />
      <ellipse cx="126" cy="132" rx="17" ry="12" />
      <path d="M91 130 h18 M57 128 h-16 M143 128 h16" />
      <path d="M58 182 l22 -10 l20 24 l20 -24 l22 10 l10 66 h-104 z" />
      <path d="M68 218 h64 M100 196 v52" />
    </>
  ),
  saude: (
    <>
      <path d="M84 50 h32 v30 h30 v32 h-30 v30 h-32 v-30 h-30 v-32 h30 z" />
      <path d="M30 210 h38 l10 -22 l16 44 l14 -34 l9 12 h53" />
    </>
  ),
  fogo: (
    <>
      <rect x="78" y="92" width="44" height="130" rx="16" />
      <path d="M90 92 v-18 h20 v18" />
      <path d="M84 70 h40" />
      <path d="M110 74 q34 0 34 34 v26" />
      <path d="M78 150 h44" />
      <path d="M100 34 c12 12 12 22 0 30 c-12 -8 -12 -18 0 -30 z" />
    </>
  ),
  documento: (
    <>
      <rect x="58" y="42" width="84" height="120" rx="7" />
      <path d="M84 42 v-10 h32 v10" />
      <path d="M74 78 h52 M74 98 h52 M74 118 h34" />
      <path d="M78 205 l15 15 l29 -31" />
      <path d="M58 245 h84" />
    </>
  )
};

// Logo completo da instituição: gravado no banco (npm run enviar-marca) e servido em /marca/logo, ou VITE_LOGO_COMPLETO_URL
const LOGO_COMPLETO = import.meta.env.VITE_LOGO_COMPLETO_URL || '/marca/logo';

export default function Ilustracao({ tipo = 'documento' }) {
  return (
    <svg className="ilustracao" viewBox="0 0 200 260" aria-hidden="true">
      {DESENHOS[tipo] || DESENHOS.documento}
    </svg>
  );
}

// Moldura das imagens: painel verde-escuro com pétalas e traços dourados à esquerda, conteúdo branco à direita
export function Moldura({ ilustracao, subtitulo, children }) {
  return (
    <div className="fundo granulado">
      <div className="moldura">
        <aside className="lateral granulado">
          <Ilustracao tipo={ilustracao} />
          <svg className="petalas" viewBox="0 0 300 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <path className="petala-clara" d="M300 60 C 230 40, 170 120, 210 200 C 240 260, 300 250, 300 250 Z" />
            <path className="petala-escura" d="M-20 560 C 60 500, 170 520, 190 600 C 210 690, 120 760, 40 800 L -20 800 Z" />
            <path className="petala-clara" d="M300 640 C 250 660, 230 720, 260 800 L 300 800 Z" />
            <path className="traco" d="M120 -10 C 140 40, 230 70, 290 40 M290 40 C 250 110, 180 160, 200 230 C 215 280, 270 290, 300 300" />
            <path className="traco" d="M-10 470 C 60 440, 150 460, 170 520 C 190 590, 120 640, 160 700 C 190 745, 260 740, 310 700" />
          </svg>
          <div className="marca">
            <img className="marca-logo" src={LOGO_COMPLETO} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
            <strong>SESMT.APP</strong>
            <span>{subtitulo}</span>
          </div>
        </aside>
        <div className="principal">{children}<footer className="rodape">Feito por <strong>Vinicius Casagrande</strong></footer></div>
      </div>
    </div>
  );
}
