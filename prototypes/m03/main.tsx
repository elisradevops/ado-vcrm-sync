import { createRoot } from 'react-dom/client';
// Second typefaces, bundled with the build and never fetched at run time (DEC-071).
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-600.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import '@fontsource/source-serif-4/latin-600.css';
import '@fontsource/source-serif-4/latin-700.css';
import '@fontsource/archivo/latin-700.css';
import '@fontsource/archivo/latin-800.css';
import '../common/tokens.css';
import './m03.css';
import './palettes.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(<App />);
