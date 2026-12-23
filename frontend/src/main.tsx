import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import { iniciarTocador } from './audio/tocador';
import { Painel } from './painel/Painel';
import './estilo/tema.css';

iniciarTocador();

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Painel />
  </StrictMode>,
);
