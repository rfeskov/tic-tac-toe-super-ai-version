module.exports = {
  apps: [
    {
      name: "four-player-infinite-ttt",
      script: "server/index.js",
      cwd: "/opt/four-player-ttt",
      instances: 1,
      exec_mode: "fork",
      env: {
        NODE_ENV: "production",
        PORT: 3000
      },
      autorestart: true,
      max_restarts: 20,
      min_uptime: "10s"
    }
  ]
};
