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
