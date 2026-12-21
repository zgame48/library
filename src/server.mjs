import { createApp } from './app.mjs';

const PORT = Number(process.env.PORT || 3000);
const { server } = createApp();

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Library Mobile App running at http://127.0.0.1:${PORT}`);
});
