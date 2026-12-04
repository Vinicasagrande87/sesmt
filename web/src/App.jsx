import { Navigate, Route, Routes } from 'react-router-dom';
import { useSessao } from './sessao';
import Layout from './componentes/Layout';
import Login from './paginas/Login';
import Painel from './paginas/Painel';
import Modulo from './paginas/Modulo';
import Epi from './paginas/Epi';

export default function App() {
  const { usuario, carregando } = useSessao();
  if (carregando) return <div className="carregando-tela">Carregando…</div>;
  if (!usuario) return <Login />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Painel />} />
        <Route path="epi" element={<Epi />} />
        <Route path="modulo/:chave" element={<Modulo />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
