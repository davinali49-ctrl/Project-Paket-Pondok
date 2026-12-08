const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

// Prisma CLI dan Prisma Client sama-sama membaca DATABASE_URL.
// Jika pengguna masih memakai konfigurasi DB_* lama, turunkan URL dari sana
// supaya perintah seperti `npm run db:generate` tetap bisa dijalankan.
function pastikanDatabaseUrl() {
    if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

    const host = process.env.DB_HOST || 'localhost';
    const port = Number(process.env.DB_PORT) || 3306;
    const user = encodeURIComponent(process.env.DB_USER || 'root');
    const password = encodeURIComponent(process.env.DB_PASSWORD || '');
    const database = encodeURIComponent(process.env.DB_NAME || 'db_paket_santri');
    process.env.DATABASE_URL = `mysql://${user}:${password}@${host}:${port}/${database}`;

    return process.env.DATABASE_URL;
}

module.exports = { pastikanDatabaseUrl };
