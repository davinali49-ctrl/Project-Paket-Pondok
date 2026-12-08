const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('../app');
const prisma = require('../config/prisma');
const db = require('../config/database');

let server;
let base;

before(async () => {
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
    await db.end();
});

test('GET /login menampilkan form login', async () => {
    const respons = await fetch(`${base}/login`);
    assert.equal(respons.status, 200);
    const html = await respons.text();
    assert.match(html, /<form/);
    assert.match(html, /name="username"/);
});

test('GET / mengalihkan ke /dashboard', async () => {
    const respons = await fetch(`${base}/`, { redirect: 'manual' });
    assert.equal(respons.status, 302);
    assert.equal(respons.headers.get('location'), '/dashboard');
});

test('halaman terproteksi mengalihkan ke login', async () => {
    const respons = await fetch(`${base}/dashboard`, { redirect: 'manual' });
    assert.equal(respons.status, 302);
    assert.equal(respons.headers.get('location'), '/login?error=2');
});
