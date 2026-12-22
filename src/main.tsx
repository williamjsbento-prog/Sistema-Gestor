import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';

const raiz = createRoot(document.getElementById('root')!);

// Import dinâmico: se a configuração for insegura (store/index.ts recusa), mostramos o motivo
// em vez de uma tela branca, sem detalhes além da mensagem de configuração.
import('./App')
  .then(({ App }) => raiz.render(<StrictMode><App /></StrictMode>))
  .catch((e: Error) => raiz.render(
    <div style={{ maxWidth: 560, margin: '15vh auto', padding: 24, fontFamily: 'system-ui' }}>
      <h1 style={{ fontSize: 20, fontWeight: 600 }}>O Gestor não pôde iniciar</h1>
      <p style={{ color: '#6B7280', marginTop: 8 }}>{e.message}</p>
    </div>,
  ));
