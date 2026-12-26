import { createChatHandler } from './api/chat.js';
import { defineConfig, loadEnv } from 'vite';
import { bookEditor } from './server/book-editor.js';

function mountChat(server) {
  const env = loadEnv(server.config.mode, server.config.envDir, ['GEMINI_', 'OPENAI_']);
  server.middlewares.use('/api/chat', createChatHandler({ env }));
}

export default defineConfig({
  plugins: [bookEditor(), {
    name: 'bookshelf-chat', configureServer: mountChat, configurePreviewServer: mountChat,
  }],
  build: {
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'] },
      },
    },
  },
});
