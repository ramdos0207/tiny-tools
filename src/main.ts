import { mount } from 'svelte';
// フォントは外部 CDN を使わず同梱する（欧文は可変ウェイト、和文は静的ウェイト）
import '@fontsource-variable/ibm-plex-sans/wght.css';
import '@fontsource/ibm-plex-sans-jp/400.css';
import '@fontsource/ibm-plex-sans-jp/600.css';
import '@fontsource/ibm-plex-sans-jp/700.css';
import './app.css';
import App from './App.svelte';

mount(App, { target: document.getElementById('app')! });
