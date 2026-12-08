const { test } = require('node:test');
const assert = require('node:assert/strict');
const { datePrismaDariInput, datePrismaSekarang, dateLokalDariPrisma } = require('../utils/tanggal');

test('datePrismaDariInput memperlakukan datetime-local sebagai jam dinding', () => {
    const hasil = datePrismaDariInput('2026-11-30T10:30');
    assert.equal(hasil.toISOString(), '2026-11-30T10:30:00.000Z');
});

test('nilai kosong menjadi null', () => {
    assert.equal(datePrismaDariInput(''), null);
    assert.equal(dateLokalDariPrisma(null), null);
});

test('round trip Prisma -> lokal tidak menggeser jam', () => {
    const lokal = dateLokalDariPrisma(datePrismaDariInput('2026-11-30T10:30'));
    assert.equal(lokal.getHours(), 10);
    assert.equal(lokal.getMinutes(), 30);
});

test('datePrismaSekarang setara dengan NOW() MySQL', () => {
    const sekarang = new Date();
    const hasil = datePrismaSekarang();
    const ekspektasi = sekarang.getTime() - sekarang.getTimezoneOffset() * 60000;
    assert.ok(Math.abs(hasil.getTime() - ekspektasi) < 2000);
});
