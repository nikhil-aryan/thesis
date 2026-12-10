import { AppRegistry } from 'react-native';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

AppRegistry.registerComponent('ThesisScreening', () => App);

const rootElement = document.getElementById('root')!;
createRoot(rootElement).render(<App />);
