module.exports = {
  apps: [
    {
      name: 'bizcon2027',
      script: 'node_modules/.bin/tsx',
      args: 'server.ts',
      cwd: __dirname,
      env: { NODE_ENV: 'production', PORT: 3050 },
      max_memory_restart: '500M',
    },
  ],
};
