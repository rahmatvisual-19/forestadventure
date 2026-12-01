import { app } from './app';

const PORT = Number(process.env.PORT || 3001);

const server = app.listen(PORT, () => {
  console.log(`\n=============================================================`);
  console.log(`  Server API berjalan di   : http://localhost:${PORT}`);
  console.log(`  Buka Website di Browser  : http://localhost:5173`);
  console.log(`  Panel Admin              : http://localhost:5173/admin`);
  console.log(`=============================================================\n`);
});

server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`\n[Info] Port ${PORT} sudah digunakan oleh proses server sebelumnya.`);
    console.log(`       Buka Website di Browser: http://localhost:5173\n`);
  } else {
    console.error('Server error:', err);
  }
});
