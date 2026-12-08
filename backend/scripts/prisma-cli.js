const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pastikanDatabaseUrl } = require('../config/prisma-env');

pastikanDatabaseUrl();

const prismaBin = path.join(__dirname, '..', 'node_modules', 'prisma', 'build', 'index.js');
const hasil = spawnSync(process.execPath, [prismaBin, ...process.argv.slice(2)], {
    stdio: 'inherit'
});

process.exit(hasil.status ?? 1);
