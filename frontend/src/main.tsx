import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/instrument-sans';
import { espelharCaptura, iniciarCaptura } from './audio/captura';
import { iniciarTocador } from './audio/tocador';
import { Painel } from './painel/Painel';
import { Widget } from './widget/Widget';
import './estilo/tema.css';
import './estilo/widget.css';

// A mesma tela serve as duas janelas. Só o widget ouve o microfone e toca a voz: ele existe com o painel
// fechado, e assim a voz nunca sai em dobro. O painel só espelha a situação do microfone.
const ehWidget = new URLSearchParams(window.location.search).get('janela') === 'widget';

if (ehWidget) {
  document.documentElement.classList.add('janela-widget');
  document.title = 'Jarvis Script · anel';
  iniciarTocador();
  iniciarCaptura();
} else {
  espelharCaptura();
}

createRoot(document.getElementById('raiz')!).render(<StrictMode>{ehWidget ? <Widget /> : <Painel />}</StrictMode>);
