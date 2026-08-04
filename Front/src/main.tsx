import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from '@/App';
import { ProveedorAutenticacion } from '@/contexto/contexto-autenticacion';
import '@/estilos/global.css';

const contenedor = document.getElementById('raiz');

if (!contenedor) {
  throw new Error('No se encontro el elemento #raiz en index.html.');
}

createRoot(contenedor).render(
  <StrictMode>
    <BrowserRouter>
      {/* La sesion envuelve al enrutador: las rutas protegidas la consultan. */}
      <ProveedorAutenticacion>
        <App />
      </ProveedorAutenticacion>
    </BrowserRouter>
  </StrictMode>,
);
