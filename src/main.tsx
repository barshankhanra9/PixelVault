import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initPwaUpdater } from './utils/pwaUpdater';

initPwaUpdater();

createRoot(document.getElementById('root')!).render(<App />);
