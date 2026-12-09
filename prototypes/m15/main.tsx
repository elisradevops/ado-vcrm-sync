import { createRoot } from 'react-dom/client';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/latin-800.css';
// The product's own styles, as in M05 to M14.
import '../../web/src/workspace/palette.css';
import '../../web/src/workspace/workspace.css';
import '../m09/m09.css';
import '../m14/m14.css';
import './m15.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
