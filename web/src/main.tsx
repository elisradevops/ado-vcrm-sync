import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { MotionRoot } from './fx/fx';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <MotionRoot>
      <App />
    </MotionRoot>
  </React.StrictMode>,
);
