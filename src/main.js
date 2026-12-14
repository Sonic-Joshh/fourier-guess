import './styles/main.css';
import { startApp } from './ui/app.js';
import { startHost } from './ui/host.js';

const root = document.getElementById('app');
if (location.hash === '#host') startHost(root);
else startApp(root);
