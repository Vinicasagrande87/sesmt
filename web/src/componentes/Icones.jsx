// Ícones pequenos em traço (sem biblioteca)
const Icone = ({ children }) => (
  <svg className="icone" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
);

export const IconeUsuario = () => (
  <Icone><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></Icone>
);
export const IconeCadeado = () => (
  <Icone><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></Icone>
);
export const IconeLocal = () => (
  <Icone><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></Icone>
);
export const IconeCalendario = () => (
  <Icone><rect x="4" y="5" width="16" height="16" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></Icone>
);

// Ícones da barra lateral
const IconeGrande = ({ children }) => (
  <svg className="icone icone-trilho" viewBox="0 0 24 24" aria-hidden="true">{children}</svg>
);
export const IconePainel = () => (
  <IconeGrande><path d="M4 17a8 8 0 1 1 16 0" /><path d="M12 17l4-5" /><path d="M6.5 11.5l1 .6M12 7v1.2M17.5 11.5l-1 .6" /></IconeGrande>
);
export const IconeCapacete = () => (
  <IconeGrande><path d="M5 15a7 7 0 0 1 14 0" /><path d="M3 15h18v2H3z" /><path d="M10 8V5h4v3" /></IconeGrande>
);
export const IconePessoas = () => (
  <IconeGrande><circle cx="9" cy="8" r="3.2" /><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14.2c2.8 0 5 2 5 5" /></IconeGrande>
);
export const IconeRisco = () => (
  <IconeGrande><path d="M12 3l10 17H2z" /><path d="M12 10v4M12 17v.5" /></IconeGrande>
);
export const IconeFogo = () => (
  <IconeGrande><path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.4 1.2-3.8 2.4-5 .2 1.6 1 2.6 2 3 .3-3-0.6-5.5.6-8z" /></IconeGrande>
);
export const IconePrancheta = () => (
  <IconeGrande><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3" /></IconeGrande>
);
export const IconeEngrenagem = () => (
  <IconeGrande><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" /></IconeGrande>
);
export const IconeLista = () => (
  <Icone><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></Icone>
);
export const IconeDownload = () => (
  <Icone><path d="M12 4v11M7 10l5 5 5-5" /><path d="M4 20h16" /></Icone>
);
export const IconeEscudo = () => (
  <svg className="emblema" viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 4l16 6v11c0 11-7 18-16 23C15 39 8 32 8 21V10z" />
    <path d="M17 24l5 5 9-10" />
  </svg>
);
export const IconeGrade = () => (
  <svg className="icone icone-trilho" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></svg>
);
