import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import { Painel } from './painel/Painel';
import './estilo/tema.css';

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Painel />
  </StrictMode>,
);
