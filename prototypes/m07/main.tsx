import { createRoot } from 'react-dom/client';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/latin-800.css';
// The product's own styles, as in M05 and M06.
import '../../web/src/workspace/palette.css';
import '../../web/src/workspace/workspace.css';
import './m07.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
