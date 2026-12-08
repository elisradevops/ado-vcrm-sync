import React from 'react';
import ReactDOM from 'react-dom/client';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import App from './App';
import { MotionRoot } from './fx/fx';

// The Elbit brand blue (DEC-092), as in the workspace palette; the sign-in page is MUI.
const theme = createTheme({ palette: { primary: { main: '#1B458F' }, secondary: { main: '#FDE134', contrastText: '#1c2024' } }, typography: { fontSize: 13 } });
const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <MotionRoot>
        <App />
      </MotionRoot>
    </ThemeProvider>
  </React.StrictMode>,
);
