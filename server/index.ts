import 'dotenv/config';
import { createApp } from './app';
import { readConfig } from './config';

function start() {
  let config;
  try {
    config = readConfig();
  } catch (error) {
    console.error(`Invalid startup configuration: ${error instanceof Error ? error.message : 'unknown error'}`);
    process.exitCode = 1;
    return;
  }
  const server = createApp(config).listen(config.port, config.host, () => {
    if (config.logLevel === 'info' || config.logLevel === 'debug') {
      const host = config.host.includes(':') ? `[${config.host}]` : config.host;
      console.info(`SimuVerse AI listening on http://${host}:${config.port} (${config.apiKey ? 'TokenRouter free model configured' : 'offline Demo Mode'})`);
    }
  });
  server.on('error', (error: NodeJS.ErrnoException) => {
    console.error(`Could not start SimuVerse AI (${error.code ?? 'LISTEN_ERROR'}).`);
    process.exitCode = 1;
  });
}

start();
