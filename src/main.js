import './styles/main.css';
import { startApp } from './ui/app.js';
import { startHost } from './ui/host.js';

// The web app manifest (install / full-screen home-screen icon) only works when served over http(s);
// from file:// the browser would just log an error, so add it only online.
if (location.protocol.startsWith('http')) {
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = 'manifest.webmanifest';
  document.head.appendChild(link);
}

const root = document.getElementById('app');
if (location.hash === '#host') startHost(root);
else startApp(root);
