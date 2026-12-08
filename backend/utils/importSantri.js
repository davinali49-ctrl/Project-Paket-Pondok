const { teks, noHp, jenisKelamin } = require('./validasi');

function bersihkanBOM(teksInput) {
    if (!teksInput) return '';
    return String(teksInput).replace(/^\uFEFF/, '');
}

function pisahBaris(teksInput) {
    return bersihkanBOM(teksInput)
        .replace(/\r\n/g, '\n')
        .replace(/\r/g, '\n')
        .split('\n')
        .filter((baris) => baris.trim() !== '');
}

function deteksiPemisah(barisHeader) {
    const kandidat = [',', ';', '\t'];
    let terbaik = ',';
    let skor = -1;
    for (const pemisah of kandidat) {
        const jumlah = barisHeader.split(pemisah).length;
        if (jumlah > skor) {
            skor = jumlah;
            terbaik = pemisah;
        }
    }
    return terbaik;
}

function parseBarisCSV(baris, pemisah) {
    const hasil = [];
    let saatIni = '';
    let dalamKutip = false;

    for (let i = 0; i < baris.length; i++) {
        const ch = baris[i];
        if (dalamKutip) {
            if (ch === '"') {
                if (baris[i + 1] === '"') {
                    saatIni += '"';
                    i++;
                } else {
                    dalamKutip = false;
                }
            } else {
                saatIni += ch;
            }
        } else if (ch === '"') {
            dalamKutip = true;
        } else if (ch === pemisah) {
            hasil.push(saatIni);
            saatIni = '';
        } else {
            saatIni += ch;
        }
    }
    hasil.push(saatIni);
    return hasil.map((v) => v.trim());
}

function normalisasiHeader(nama) {
    return String(nama || '')
        .trim()
        .toLowerCase()
        .replace(/[\s\-]+/g, '_')
        .replace(/[^\w]/g, '');
}

const PETA_HEADER = {
    nama_santri: 'nama_santri',
    nama: 'nama_santri',
    santri: 'nama_santri',
    asrama: 'asrama',
    nama_asrama: 'asrama',
    id_asrama: 'id_asrama',
    no_hp: 'no_hp',
    nohp: 'no_hp',
    hp: 'no_hp',
    telepon: 'no_hp',
    jenis_kelamin: 'jenis_kelamin',
    jeniskelamin: 'jenis_kelamin',
    jk: 'jenis_kelamin',
    kelamin: 'jenis_kelamin',
    keterangan: 'keterangan',
    ket: 'keterangan',
    catatan: 'keterangan'
};

function normalisasiJenisKelamin(value) {
    const v = String(value || '').trim().toUpperCase();
    if (!v) return '';
    if (v === 'L' || v === 'LAKI-LAKI' || v === 'LAKI LAKI' || v === 'LAKILAKI') return 'L';
    if (v === 'P' || v === 'PEREMPUAN') return 'P';
    return String(value || '').trim();
}

function parseCSV(teksInput) {
    const baris = pisahBaris(teksInput);
    if (baris.length === 0) {
        return { error: 'Data CSV kosong. Isi data atau upload file terlebih dahulu.', rows: [], headers: [] };
    }

    const pemisah = deteksiPemisah(baris[0]);
    const headerMentah = parseBarisCSV(baris[0], pemisah);
    const headers = headerMentah.map((h) => PETA_HEADER[normalisasiHeader(h)] || normalisasiHeader(h));

    const punyaNama = headers.includes('nama_santri');
    const punyaAsrama = headers.includes('asrama') || headers.includes('id_asrama');
    if (!punyaNama || !punyaAsrama) {
        return {
            error: 'Header wajib tidak ditemukan. Minimal ada kolom: nama_santri, asrama.',
            rows: [],
            headers
        };
    }

    const rows = [];
    for (let i = 1; i < baris.length; i++) {
        const nilai = parseBarisCSV(baris[i], pemisah);
        const row = { _baris: i + 1 };
        headers.forEach((header, idx) => {
            row[header] = nilai[idx] !== undefined ? nilai[idx] : '';
        });

        // lewati baris yang benar-benar kosong
        const adaIsi = headers.some((h) => String(row[h] || '').trim() !== '');
        if (!adaIsi) continue;

        rows.push({
            baris: row._baris,
            nama_santri: String(row.nama_santri || '').trim(),
            asrama: String(row.asrama || row.id_asrama || '').trim(),
            no_hp: String(row.no_hp || '').trim(),
            jenis_kelamin: normalisasiJenisKelamin(row.jenis_kelamin),
            keterangan: String(row.keterangan || '').trim()
        });
    }

    if (rows.length === 0) {
        return { error: 'Tidak ada baris data yang bisa diproses.', rows: [], headers };
    }

    return { error: null, rows, headers };
}

function validasiBaris(row, petaAsramaByNama, petaAsramaById) {
    const pesan = [];

    const errNama = teks(row.nama_santri, { nama: 'Nama santri', max: 100, wajib: true });
    if (errNama) pesan.push(errNama);

    let idAsrama = null;
    let namaAsrama = '';
    const nilaiAsrama = String(row.asrama || '').trim();
    if (!nilaiAsrama) {
        pesan.push('Asrama wajib diisi.');
    } else if (/^\d+$/.test(nilaiAsrama)) {
        idAsrama = Number(nilaiAsrama);
        const found = petaAsramaById.get(idAsrama);
        if (!found) {
            pesan.push(`Asrama dengan ID ${nilaiAsrama} tidak ditemukan.`);
            idAsrama = null;
        } else {
            namaAsrama = found.namaAsrama;
        }
    } else {
        const found = petaAsramaByNama.get(nilaiAsrama.toLowerCase());
        if (!found) {
            pesan.push(`Asrama "${nilaiAsrama}" tidak ditemukan.`);
        } else {
            idAsrama = found.idAsrama;
            namaAsrama = found.namaAsrama;
        }
    }

    const errHp = noHp(row.no_hp);
    if (errHp) pesan.push(errHp);

    const errJk = jenisKelamin(row.jenis_kelamin);
    if (errJk) pesan.push(errJk);

    const errKet = teks(row.keterangan, { nama: 'Keterangan', max: 1000 });
    if (errKet) pesan.push(errKet);

    return {
        ...row,
        id_asrama: idAsrama,
        nama_asrama: namaAsrama,
        valid: pesan.length === 0,
        pesan
    };
}

function kunciDuplikat(namaSantri, idAsrama) {
    return `${String(namaSantri || '').trim().toLowerCase()}::${idAsrama}`;
}

function tandaiDuplikat(rows, santriExisting) {
    const petaExisting = new Map();
    for (const s of santriExisting) {
        petaExisting.set(kunciDuplikat(s.namaSantri, s.idAsrama), s);
    }

    const seen = new Set();
    return rows.map((row) => {
        if (!row.valid || !row.id_asrama) {
            return { ...row, status: row.valid ? 'valid' : 'error', duplikat_id: null };
        }

        const kunci = kunciDuplikat(row.nama_santri, row.id_asrama);
        if (seen.has(kunci)) {
            return {
                ...row,
                status: 'duplikat_file',
                duplikat_id: null,
                pesan: [...row.pesan, 'Duplikat dengan baris lain di file yang sama.']
            };
        }
        seen.add(kunci);

        const existing = petaExisting.get(kunci);
        if (existing) {
            return {
                ...row,
                status: 'duplikat_db',
                duplikat_id: existing.idSantri,
                pesan: [...row.pesan, `Sudah ada di database (ID ${existing.idSantri}).`]
            };
        }

        return { ...row, status: 'valid', duplikat_id: null };
    });
}

module.exports = {
    parseCSV,
    validasiBaris,
    tandaiDuplikat,
    normalisasiJenisKelamin,
    kunciDuplikat
};
