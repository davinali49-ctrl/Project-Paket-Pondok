const { test } = require('node:test');
const assert = require('node:assert/strict');
const validasi = require('../utils/validasi');

test('teks wajib menolak nilai kosong', () => {
    const hasil = validasi.teks('   ', { nama: 'Nama', wajib: true });
    assert.match(hasil, /wajib diisi/);
    assert.equal(validasi.teks('Davin', { nama: 'Nama', wajib: true }), null);
});

test('teks membatasi panjang karakter', () => {
    const hasil = validasi.teks('a'.repeat(101), { nama: 'Nama', max: 100 });
    assert.match(hasil, /maksimal 100 karakter/);
});

test('idPositif menolak nilai bukan bilangan bulat positif', () => {
    assert.match(validasi.idPositif('0', 'Asrama'), /wajib dipilih|tidak valid/);
    assert.match(validasi.idPositif('-2', 'Asrama'), /tidak valid/);
    assert.match(validasi.idPositif('abc', 'Asrama'), /tidak valid/);
    assert.equal(validasi.idPositif('7', 'Asrama'), null);
});

test('idOpsional mengembalikan null untuk nilai kosong', () => {
    assert.deepEqual(validasi.idOpsional('', 'Santri'), { error: null, nilai: null });
    assert.deepEqual(validasi.idOpsional('9', 'Santri'), { error: null, nilai: 9 });
    assert.match(validasi.idOpsional('x', 'Santri').error, /tidak valid/);
});

test('kapasitas menerima nol dan menolak nilai negatif', () => {
    assert.deepEqual(validasi.kapasitas('0'), { error: null, nilai: 0 });
    assert.deepEqual(validasi.kapasitas(''), { error: null, nilai: null });
    assert.match(validasi.kapasitas('-1').error, /non-negatif/);
});

test('noHp menolak huruf dan panjang berlebih', () => {
    assert.equal(validasi.noHp('0812-3456'), null);
    assert.match(validasi.noHp('0812abc'), /No. HP/);
    assert.match(validasi.noHp('1'.repeat(21)), /maksimal 20 karakter/);
});

test('jenisKelamin hanya menerima L atau P', () => {
    assert.equal(validasi.jenisKelamin('L'), null);
    assert.equal(validasi.jenisKelamin(''), null);
    assert.match(validasi.jenisKelamin('X'), /tidak valid/);
});

test('tanggalDiterima menolak tanggal tidak valid', () => {
    assert.equal(validasi.tanggalDiterima('2026-11-30T10:30'), null);
    assert.match(validasi.tanggalDiterima(''), /wajib diisi/);
    assert.match(validasi.tanggalDiterima('2026-13-45T10:30'), /tidak valid/);
});

test('pertama mengambil pesan error pertama', () => {
    assert.equal(validasi.pertama(null, '', 'Ada error', 'Error kedua'), 'Ada error');
    assert.equal(validasi.pertama(null, ''), null);
});
