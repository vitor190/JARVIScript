import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import { iniciarCaptura } from './audio/captura';
import { iniciarTocador } from './audio/tocador';
import { Painel } from './painel/Painel';
import './estilo/tema.css';

iniciarTocador();
iniciarCaptura();

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <Painel />
  </StrictMode>,
);
