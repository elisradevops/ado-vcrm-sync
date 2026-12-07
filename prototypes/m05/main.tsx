import { createRoot } from 'react-dom/client';
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/latin-800.css';
// The product's own styles: the Clean look as built (DEC-080), not a copy.
import '../../web/src/workspace/palette.css';
import '../../web/src/workspace/workspace.css';
import './m05.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
