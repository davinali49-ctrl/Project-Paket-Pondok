const { datePrismaDariInput } = require('./tanggal');

function teks(value, { nama, max = 255, wajib = false } = {}) {
    const nilai = String(value == null ? '' : value).trim();
    if (wajib && !nilai) return `${nama} wajib diisi.`;
    if (nilai.length > max) return `${nama} maksimal ${max} karakter.`;
    return null;
}

function idPositif(value, nama) {
    if (value === '' || value === null || value === undefined) return `${nama} wajib dipilih.`;
    const angka = Number(value);
    if (!Number.isInteger(angka) || angka <= 0) return `${nama} tidak valid.`;
    return null;
}

function idOpsional(value, nama) {
    if (value === '' || value === null || value === undefined) return { error: null, nilai: null };
    const angka = Number(value);
    if (!Number.isInteger(angka) || angka <= 0) return { error: `${nama} tidak valid.`, nilai: null };
    return { error: null, nilai: angka };
}

function kapasitas(value) {
    if (value === '' || value === null || value === undefined) return { error: null, nilai: null };
    const angka = Number(value);
    if (!Number.isInteger(angka) || angka < 0) {
        return { error: 'Kapasitas harus berupa bilangan bulat non-negatif.', nilai: null };
    }
    return { error: null, nilai: angka };
}

function noHp(value, nama = 'No. HP') {
    const nilai = String(value == null ? '' : value).trim();
    if (!nilai) return null;
    if (nilai.length > 20) return `${nama} maksimal 20 karakter.`;
    if (!/^[0-9+\-\s()]+$/.test(nilai)) return `${nama} hanya boleh berisi angka dan tanda baca yang umum dipakai.`;
    return null;
}

function jenisKelamin(value) {
    const nilai = String(value || '').trim();
    if (nilai && !['L', 'P'].includes(nilai)) return 'Jenis kelamin tidak valid.';
    return null;
}

function tanggalDiterima(value) {
    const teksTanggal = String(value == null ? '' : value).trim();
    if (!teksTanggal) return 'Tanggal diterima wajib diisi.';
    const tanggal = datePrismaDariInput(teksTanggal);
    if (!tanggal || Number.isNaN(tanggal.getTime())) return 'Tanggal diterima tidak valid.';
    return null;
}

function pertama(...pesan) {
    return pesan.find(Boolean) || null;
}

module.exports = {
    teks,
    idPositif,
    idOpsional,
    kapasitas,
    noHp,
    jenisKelamin,
    tanggalDiterima,
    pertama
};
