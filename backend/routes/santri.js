const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { requireLogin } = require('../middleware/auth');
const { logAktivitas } = require('../utils/aktivitas');
const { teks, idPositif, noHp, jenisKelamin, pertama } = require('../utils/validasi');
const { parseCSV, validasiBaris, tandaiDuplikat } = require('../utils/importSantri');

// Semua route santri hanya boleh diakses setelah login
router.use(requireLogin);

function ambilNilai(body) {
    return {
        nama_santri: (body.nama_santri || '').trim(),
        asrama: (body.asrama || '').trim(),
        no_hp: (body.no_hp || '').trim(),
        jenis_kelamin: (body.jenis_kelamin || '').trim(),
        keterangan: (body.keterangan || '').trim()
    };
}

function validasiForm(nilai) {
    return pertama(
        teks(nilai.nama_santri, { nama: 'Nama santri', max: 100, wajib: true }),
        idPositif(nilai.asrama, 'Asrama'),
        noHp(nilai.no_hp),
        jenisKelamin(nilai.jenis_kelamin),
        teks(nilai.keterangan, { nama: 'Keterangan', max: 1000 })
    );
}

async function cekAsrama(idAsrama) {
    const asrama = await prisma.asrama.findUnique({
        where: { idAsrama },
        select: { idAsrama: true }
    });
    return asrama ? null : 'Asrama tidak ditemukan.';
}

async function daftarAsramaForm() {
    const asrama = await prisma.asrama.findMany({
        select: { idAsrama: true, namaAsrama: true },
        orderBy: { namaAsrama: 'asc' }
    });
    return asrama.map((a) => ({ id_asrama: a.idAsrama, nama_asrama: a.namaAsrama }));
}

function keDataSantri(santri, jumlahDiambil = 0) {
    return {
        id_santri: santri.idSantri,
        nama_santri: santri.namaSantri,
        id_asrama: santri.idAsrama,
        nama_asrama: santri.asrama ? santri.asrama.namaAsrama : null,
        no_hp: santri.noHp,
        jenis_kelamin: santri.jenisKelamin,
        keterangan: santri.keterangan,
        jumlah_paket: santri._count ? santri._count.paket : 0,
        paket_diambil: jumlahDiambil
    };
}

// Daftar Santri (dengan asrama dari tabel master)
router.get('/santri', async (req, res) => {
    const daftar = await prisma.santri.findMany({
        orderBy: { namaSantri: 'asc' },
        include: { asrama: true, _count: { select: { paket: true } } }
    });

    const ids = daftar.map((s) => s.idSantri);
    const diambil = ids.length > 0
        ? await prisma.paket.groupBy({
            by: ['idSantri'],
            where: { idSantri: { in: ids }, pengambilan: { isNot: null } },
            _count: { _all: true }
        })
        : [];
    const petaDiambil = new Map(diambil.map((item) => [item.idSantri, item._count._all]));
    const santri = daftar.map((item) => keDataSantri(item, petaDiambil.get(item.idSantri) || 0));

    res.render('santri/index', {
        santri,
        msg: req.query.msg,
        error: req.query.error
    });
});

// Form Tambah Santri
router.get('/santri/tambah', async (req, res) => {
    res.render('santri/form', {
        mode: 'tambah',
        santri: null,
        daftarAsrama: await daftarAsramaForm(),
        error: null,
        nilai: null
    });
});

// Simpan Santri Baru
router.post('/santri', async (req, res) => {
    const nilai = ambilNilai(req.body);
    const error = validasiForm(nilai);
    const idAsrama = Number(nilai.asrama);

    if (!error) {
        const errorRelasi = await cekAsrama(idAsrama);
        if (errorRelasi) {
            return res.status(400).render('santri/form', {
                mode: 'tambah',
                santri: null,
                daftarAsrama: await daftarAsramaForm(),
                error: errorRelasi,
                nilai
            });
        }
    }

    if (error) {
        return res.status(400).render('santri/form', {
            mode: 'tambah',
            santri: null,
            daftarAsrama: await daftarAsramaForm(),
            error,
            nilai
        });
    }

    const hasil = await prisma.santri.create({
        data: {
            namaSantri: nilai.nama_santri,
            idAsrama,
            noHp: nilai.no_hp || null,
            jenisKelamin: nilai.jenis_kelamin || null,
            keterangan: nilai.keterangan || null
        }
    });

    await logAktivitas(req.session.id_petugas, 'TAMBAH_SANTRI', `Menambahkan santri "${nilai.nama_santri}" (#${hasil.idSantri})`, 'SANTRI');
    res.redirect('/santri?msg=' + encodeURIComponent('Santri berhasil ditambahkan.'));
});

// Form Import Santri (CSV / paste)
router.get('/santri/import', async (req, res) => {
    res.render('santri/import', {
        daftarAsrama: await daftarAsramaForm(),
        msg: req.query.msg || null,
        error: null,
        nilai: { teks_csv: '', mode_duplikat: 'lewati' }
    });
});

// Template CSV untuk diunduh
router.get('/santri/import/template', (req, res) => {
    const contoh = [
        'nama_santri,asrama,no_hp,jenis_kelamin,keterangan',
        'Ahmad Fauzi,Al-Hikam (atas),081234567890,L,Contoh data',
        'Siti Aminah,At-Taufiq,081298765432,P,'
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="template-import-santri.csv"');
    res.send('\uFEFF' + contoh);
});

async function bangunPreview(teksCsv) {
    const hasilParse = parseCSV(teksCsv);
    if (hasilParse.error) {
        return { error: hasilParse.error, rows: [] };
    }

    const asrama = await prisma.asrama.findMany({
        select: { idAsrama: true, namaAsrama: true }
    });
    const petaByNama = new Map(asrama.map((a) => [a.namaAsrama.toLowerCase().trim(), a]));
    const petaById = new Map(asrama.map((a) => [a.idAsrama, a]));

    const divalidasi = hasilParse.rows.map((row) => validasiBaris(row, petaByNama, petaById));

    const namaKunci = divalidasi
        .filter((r) => r.valid && r.id_asrama)
        .map((r) => r.nama_santri);
    // ambil existing yang relevan (berdasarkan nama) lalu cocokkan by nama+asrama
    const existing = namaKunci.length > 0
        ? await prisma.santri.findMany({
            where: { namaSantri: { in: namaKunci } },
            select: { idSantri: true, namaSantri: true, idAsrama: true }
        })
        : [];

    const rows = tandaiDuplikat(divalidasi, existing);
    return { error: null, rows };
}

function ringkasRows(rows) {
    return {
        total: rows.length,
        valid: rows.filter((r) => r.status === 'valid').length,
        duplikat_db: rows.filter((r) => r.status === 'duplikat_db').length,
        duplikat_file: rows.filter((r) => r.status === 'duplikat_file').length,
        error: rows.filter((r) => r.status === 'error').length
    };
}

// Preview hasil import
router.post('/santri/import/preview', async (req, res) => {
    const teksCsv = String(req.body.teks_csv || '');
    const modeDuplikat = req.body.mode_duplikat === 'perbarui' ? 'perbarui' : 'lewati';
    const nilai = { teks_csv: teksCsv, mode_duplikat: modeDuplikat };

    if (!teksCsv.trim()) {
        return res.status(400).render('santri/import', {
            daftarAsrama: await daftarAsramaForm(),
            msg: null,
            error: 'Tempelkan data CSV atau pilih file terlebih dahulu.',
            nilai
        });
    }

    if (teksCsv.length > 200000) {
        return res.status(400).render('santri/import', {
            daftarAsrama: await daftarAsramaForm(),
            msg: null,
            error: 'Data terlalu besar. Maksimal 200.000 karakter per import.',
            nilai
        });
    }

    const hasil = await bangunPreview(teksCsv);
    if (hasil.error) {
        return res.status(400).render('santri/import', {
            daftarAsrama: await daftarAsramaForm(),
            msg: null,
            error: hasil.error,
            nilai
        });
    }

    res.render('santri/import-preview', {
        rows: hasil.rows,
        ringkasan: ringkasRows(hasil.rows),
        modeDuplikat,
        rowsJson: JSON.stringify(hasil.rows)
    });
});

// Simpan hasil import
router.post('/santri/import/simpan', async (req, res) => {
    const modeDuplikat = req.body.mode_duplikat === 'perbarui' ? 'perbarui' : 'lewati';
    let rows;
    try {
        rows = JSON.parse(req.body.rows_json || '[]');
    } catch {
        return res.redirect('/santri/import?msg=' + encodeURIComponent('Data import tidak valid. Silakan ulangi preview.'));
    }

    if (!Array.isArray(rows) || rows.length === 0) {
        return res.redirect('/santri?msg=' + encodeURIComponent('Tidak ada data untuk diimport.'));
    }
    if (rows.length > 500) {
        return res.redirect('/santri/import?msg=' + encodeURIComponent('Maksimal 500 baris per import.'));
    }

    // Re-validasi server-side
    const asrama = await prisma.asrama.findMany({ select: { idAsrama: true, namaAsrama: true } });
    const petaByNama = new Map(asrama.map((a) => [a.namaAsrama.toLowerCase().trim(), a]));
    const petaById = new Map(asrama.map((a) => [a.idAsrama, a]));
    const existing = await prisma.santri.findMany({ select: { idSantri: true, namaSantri: true, idAsrama: true } });
    const divalidasi = rows.map((row) => validasiBaris({
        nama_santri: row.nama_santri,
        asrama: row.asrama,
        no_hp: row.no_hp,
        jenis_kelamin: row.jenis_kelamin,
        keterangan: row.keterangan
    }, petaByNama, petaById));
    const finalRows = tandaiDuplikat(divalidasi, existing);

    let dibuat = 0;
    let diperbarui = 0;
    let dilewati = 0;
    let gagal = 0;

    const dataBaru = [];
    for (const row of finalRows) {
        if (row.status === 'error' || row.status === 'duplikat_file') {
            gagal++;
            continue;
        }
        if (row.status === 'duplikat_db') {
            if (modeDuplikat === 'perbarui' && row.duplikat_id) {
                await prisma.santri.update({
                    where: { idSantri: row.duplikat_id },
                    data: {
                        namaSantri: row.nama_santri,
                        idAsrama: row.id_asrama,
                        noHp: row.no_hp || null,
                        jenisKelamin: row.jenis_kelamin || null,
                        keterangan: row.keterangan || null
                    }
                });
                diperbarui++;
            } else {
                dilewati++;
            }
            continue;
        }
        // valid
        dataBaru.push({
            namaSantri: row.nama_santri,
            idAsrama: row.id_asrama,
            noHp: row.no_hp || null,
            jenisKelamin: row.jenis_kelamin || null,
            keterangan: row.keterangan || null
        });
    }

    if (dataBaru.length > 0) {
        const hasil = await prisma.santri.createMany({ data: dataBaru });
        dibuat = hasil.count;
    }

    await logAktivitas(
        req.session.id_petugas,
        'IMPORT_SANTRI',
        `Import santri: ${dibuat} baru, ${diperbarui} diperbarui, ${dilewati} dilewati, ${gagal} gagal`,
        'SANTRI'
    );

    const pesan = `Import selesai: ${dibuat} ditambahkan, ${diperbarui} diperbarui, ${dilewati} dilewati, ${gagal} gagal.`;
    res.redirect('/santri?msg=' + encodeURIComponent(pesan));
});

// Form Edit Santri
router.get('/santri/:id/edit', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/santri');

    const santri = await prisma.santri.findUnique({ where: { idSantri: id } });
    if (!santri) return res.status(404).send('Santri tidak ditemukan.');

    res.render('santri/form', {
        mode: 'edit',
        santri: keDataSantri(santri),
        daftarAsrama: await daftarAsramaForm(),
        error: null,
        nilai: null
    });
});

// Proses Ubah Santri
router.post('/santri/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/santri');

    const nilai = ambilNilai(req.body);
    const error = validasiForm(nilai);
    const idAsrama = Number(nilai.asrama);

    if (!error) {
        const errorRelasi = await cekAsrama(idAsrama);
        if (errorRelasi) {
            return res.status(400).render('santri/form', {
                mode: 'edit',
                santri: { id_santri: id, ...nilai },
                daftarAsrama: await daftarAsramaForm(),
                error: errorRelasi,
                nilai
            });
        }
    }

    if (error) {
        return res.status(400).render('santri/form', {
            mode: 'edit',
            santri: { id_santri: id, ...nilai },
            daftarAsrama: await daftarAsramaForm(),
            error,
            nilai
        });
    }

    await prisma.santri.update({
        where: { idSantri: id },
        data: {
            namaSantri: nilai.nama_santri,
            idAsrama,
            noHp: nilai.no_hp || null,
            jenisKelamin: nilai.jenis_kelamin || null,
            keterangan: nilai.keterangan || null
        }
    });

    await logAktivitas(req.session.id_petugas, 'UBAH_SANTRI', `Mengubah santri #${id}`, 'SANTRI');
    res.redirect('/santri?msg=' + encodeURIComponent('Santri berhasil diubah.'));
});

// Proses Hapus Santri (ditolak jika masih terpaut paket)
router.post('/santri/:id/hapus', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/santri');

    const jumlahPaket = await prisma.paket.count({ where: { idSantri: id } });
    if (jumlahPaket > 0) {
        return res.redirect('/santri?error=' + encodeURIComponent(
            `Santri ini masih memiliki ${jumlahPaket} paket. Hapus/hubungkan paketnya terlebih dahulu.`
        ));
    }

    const hasil = await prisma.santri.deleteMany({ where: { idSantri: id } });
    if (hasil.count === 0) {
        return res.redirect('/santri?error=' + encodeURIComponent('Santri tidak ditemukan.'));
    }

    await logAktivitas(req.session.id_petugas, 'HAPUS_SANTRI', `Menghapus santri #${id}`, 'SANTRI');
    res.redirect('/santri?msg=' + encodeURIComponent('Santri berhasil dihapus.'));
});

module.exports = router;
