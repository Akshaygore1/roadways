import { defineConfig } from 'vite';

export default defineConfig({
  appType: 'mpa',
  build: {
    rolldownOptions: {
      input: ['index.html', 'wheel/index.html', 'how-to-play/index.html', 'about/index.html', 'privacy/index.html', 'mumbai-pune-truck-route/index.html', '404.html']
    }
  },
  server: {
    port: 3000,
    open: true
  }
});
