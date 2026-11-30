const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { requireLogin } = require('../middleware/auth');
const { logAktivitas } = require('../utils/aktivitas');
const { teks, idPositif, noHp, jenisKelamin, pertama } = require('../utils/validasi');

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
