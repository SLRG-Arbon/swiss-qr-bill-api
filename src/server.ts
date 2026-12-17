import { createApp } from './app.js';
import { loadConfig } from './config.js';

let config;
try {
  config = loadConfig(process.env);
} catch (err) {
  console.error(err instanceof Error ? err.message : 'Startup configuration failed');
  process.exit(1);
}

const app = createApp(config);

const server = app.listen(config.port, '0.0.0.0', () => {
  console.log(
    `Swiss QR-Bill API listening on port ${config.port} (env=${config.nodeEnv}, docs=${config.enableDocs})`,
  );
});

const shutdown = (signal: string) => {
  console.log(`Received ${signal}; shutting down gracefully...`);
  server.close((err) => {
    if (err) {
      console.error('Error during shutdown:', err.message);
      process.exit(1);
    }
    process.exit(0);
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
