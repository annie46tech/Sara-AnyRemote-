import { buildApp } from './app.js';

async function main() {
  const { app, config } = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'Shutting down Sara signaling server');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: config.port, host: config.host });
  app.log.info(`Sara (AnyRemote) signaling server listening on http://${config.host}:${config.port}`);
}

main().catch((err) => {
  console.error('Failed to start Sara signaling server:', err);
  process.exit(1);
});
