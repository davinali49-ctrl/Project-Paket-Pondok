const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseCSV, validasiBaris, tandaiDuplikat, normalisasiJenisKelamin } = require('../utils/importSantri');

const asrama = [
    { idAsrama: 6, namaAsrama: 'Al-Hikam (atas)' },
    { idAsrama: 7, namaAsrama: 'Al-Hikam (bawah)' }
];
const petaByNama = new Map(asrama.map((a) => [a.namaAsrama.toLowerCase().trim(), a]));
const petaById = new Map(asrama.map((a) => [a.idAsrama, a]));

test('parseCSV membaca CSV dengan header dan baris data', () => {
    const hasil = parseCSV('nama_santri,asrama,no_hp,jenis_kelamin,keterangan\nAhmad,Al-Hikam (atas),08123,L,tes');
    assert.equal(hasil.error, null);
    assert.equal(hasil.rows.length, 1);
    assert.equal(hasil.rows[0].nama_santri, 'Ahmad');
    assert.equal(hasil.rows[0].asrama, 'Al-Hikam (atas)');
});

test('parseCSV mendukung pemisah titik koma dan BOM', () => {
    const hasil = parseCSV('\uFEFFnama_santri;asrama;jenis_kelamin\nSiti;7;Perempuan');
    assert.equal(hasil.error, null);
    assert.equal(hasil.rows[0].nama_santri, 'Siti');
    assert.equal(hasil.rows[0].asrama, '7');
    assert.equal(hasil.rows[0].jenis_kelamin, 'P');
});

test('parseCSV menolak header wajib yang hilang', () => {
    const hasil = parseCSV('nama_santri,no_hp\nAhmad,08123');
    assert.match(hasil.error, /Header wajib/);
});

test('validasiBaris menerima asrama berdasarkan ID dan nama', () => {
    const byId = validasiBaris({ nama_santri: 'A', asrama: '6', no_hp: '', jenis_kelamin: 'L', keterangan: '' }, petaByNama, petaById);
    assert.equal(byId.valid, true);
    assert.equal(byId.id_asrama, 6);

    const byNama = validasiBaris({ nama_santri: 'B', asrama: 'Al-Hikam (bawah)', no_hp: '', jenis_kelamin: 'P', keterangan: '' }, petaByNama, petaById);
    assert.equal(byNama.valid, true);
    assert.equal(byNama.id_asrama, 7);
});

test('validasiBaris menolak asrama tidak dikenal dan data invalid', () => {
    const hasil = validasiBaris({ nama_santri: '', asrama: 'Tidak Ada', no_hp: 'abc', jenis_kelamin: 'X', keterangan: '' }, petaByNama, petaById);
    assert.equal(hasil.valid, false);
    assert.ok(hasil.pesan.some((p) => /Nama santri/.test(p)));
    assert.ok(hasil.pesan.some((p) => /Asrama/.test(p)));
    assert.ok(hasil.pesan.some((p) => /No. HP/.test(p)));
    assert.ok(hasil.pesan.some((p) => /Jenis kelamin/.test(p)));
});

test('tandaiDuplikat mendeteksi duplikat DB dan duplikat file', () => {
    const rows = [
        { nama_santri: 'Ahmad', asrama: '6', id_asrama: 6, no_hp: '', jenis_kelamin: 'L', keterangan: '', valid: true, pesan: [] },
        { nama_santri: 'Ahmad', asrama: '6', id_asrama: 6, no_hp: '', jenis_kelamin: 'L', keterangan: '', valid: true, pesan: [] },
        { nama_santri: 'Baru', asrama: '7', id_asrama: 7, no_hp: '', jenis_kelamin: '', keterangan: '', valid: true, pesan: [] }
    ];
    const existing = [{ idSantri: 99, namaSantri: 'Ahmad', idAsrama: 6 }];
    const hasil = tandaiDuplikat(rows, existing);
    assert.equal(hasil[0].status, 'duplikat_db');
    assert.equal(hasil[1].status, 'duplikat_file');
    assert.equal(hasil[2].status, 'valid');
});

test('normalisasiJenisKelamin menerima variasi umum', () => {
    assert.equal(normalisasiJenisKelamin('Laki-laki'), 'L');
    assert.equal(normalisasiJenisKelamin('perempuan'), 'P');
    assert.equal(normalisasiJenisKelamin(''), '');
});
