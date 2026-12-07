import { createRoot } from 'react-dom/client';
// Typefaces per option, bundled (DEC-071): 1 Manrope, 2 IBM Plex Sans, 3 Source Serif 4.
import '@fontsource/manrope/latin-400.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/latin-800.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/source-serif-4/latin-700.css';
import '../m03/palettes.css';
import './m04.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
