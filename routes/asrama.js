const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { requireLogin } = require('../middleware/auth');
const { logAktivitas } = require('../utils/aktivitas');
const { teks, kapasitas, noHp, pertama } = require('../utils/validasi');

// Semua route asrama hanya boleh diakses setelah login
router.use(requireLogin);

function ambilNilai(body) {
    return {
        nama_asrama: (body.nama_asrama || '').trim(),
        pembimbing_asrama: (body.pembimbing_asrama || '').trim(),
        no_hp_pembimbing: (body.no_hp_pembimbing || '').trim(),
        kapasitas: body.kapasitas ? Number(body.kapasitas) || null : null,
        keterangan: (body.keterangan || '').trim()
    };
}

function validasiForm(nilai) {
    const kap = kapasitas(nilai.kapasitas);
    return pertama(
        teks(nilai.nama_asrama, { nama: 'Nama asrama', max: 100, wajib: true }),
        teks(nilai.pembimbing_asrama, { nama: 'Pembimbing asrama', max: 100 }),
        noHp(nilai.no_hp_pembimbing, 'No. HP pembimbing'),
        kap.error,
        teks(nilai.keterangan, { nama: 'Keterangan', max: 1000 })
    );
}

function keDataAsrama(asrama) {
    return {
        id_asrama: asrama.idAsrama,
        nama_asrama: asrama.namaAsrama,
        pembimbing_asrama: asrama.pembimbingAsrama,
        no_hp_pembimbing: asrama.noHpPembimbing,
        kapasitas: asrama.kapasitas,
        keterangan: asrama.keterangan
    };
}

// Daftar Asrama (beserta jumlah santri)
router.get('/asrama', async (req, res) => {
    const daftarAsrama = await prisma.asrama.findMany({
        orderBy: { namaAsrama: 'asc' },
        include: { _count: { select: { santri: true } } }
    });
    const asrama = daftarAsrama.map((item) => ({
        ...keDataAsrama(item),
        jumlah_santri: item._count.santri
    }));

    res.render('asrama/index', {
        asrama,
        msg: req.query.msg,
        error: req.query.error
    });
});

// Form Tambah Asrama
router.get('/asrama/tambah', (req, res) => {
    res.render('asrama/form', { mode: 'tambah', asrama: null, error: null, nilai: null });
});

// Simpan Asrama Baru
router.post('/asrama', async (req, res) => {
    const nilai = ambilNilai(req.body);

    const error = validasiForm(nilai);
    if (error) {
        return res.status(400).render('asrama/form', {
            mode: 'tambah', asrama: null, error, nilai
        });
    }

    const duplikat = await prisma.asrama.findFirst({
        where: { namaAsrama: nilai.nama_asrama },
        select: { idAsrama: true }
    });
    if (duplikat) {
        return res.status(400).render('asrama/form', {
            mode: 'tambah', asrama: null, error: 'Nama asrama sudah ada.', nilai
        });
    }

    const hasil = await prisma.asrama.create({
        data: {
            namaAsrama: nilai.nama_asrama,
            pembimbingAsrama: nilai.pembimbing_asrama || null,
            noHpPembimbing: nilai.no_hp_pembimbing || null,
            kapasitas: nilai.kapasitas,
            keterangan: nilai.keterangan || null
        }
    });

    await logAktivitas(req.session.id_petugas, 'TAMBAH_ASRAMA', `Menambahkan asrama "${nilai.nama_asrama}" (#${hasil.idAsrama})`, 'ASRAMA');
    res.redirect('/asrama?msg=' + encodeURIComponent('Asrama berhasil ditambahkan.'));
});

// Form Edit Asrama
router.get('/asrama/:id/edit', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/asrama');

    const asrama = await prisma.asrama.findUnique({ where: { idAsrama: id } });
    if (!asrama) return res.status(404).send('Asrama tidak ditemukan.');

    res.render('asrama/form', { mode: 'edit', asrama: keDataAsrama(asrama), error: null, nilai: null });
});

// Proses Ubah Asrama (ganti nama / keterangan)
router.post('/asrama/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/asrama');

    const nilai = ambilNilai(req.body);

    const error = validasiForm(nilai);
    if (error) {
        return res.status(400).render('asrama/form', {
            mode: 'edit', asrama: { id_asrama: id, ...nilai }, error, nilai
        });
    }

    const duplikat = await prisma.asrama.findFirst({
        where: { namaAsrama: nilai.nama_asrama, idAsrama: { not: id } },
        select: { idAsrama: true }
    });
    if (duplikat) {
        return res.status(400).render('asrama/form', {
            mode: 'edit', asrama: { id_asrama: id, ...nilai }, error: 'Nama asrama sudah dipakai.', nilai
        });
    }

    await prisma.asrama.update({
        where: { idAsrama: id },
        data: {
            namaAsrama: nilai.nama_asrama,
            pembimbingAsrama: nilai.pembimbing_asrama || null,
            noHpPembimbing: nilai.no_hp_pembimbing || null,
            kapasitas: nilai.kapasitas,
            keterangan: nilai.keterangan || null
        }
    });

    await logAktivitas(req.session.id_petugas, 'UBAH_ASRAMA', `Mengubah asrama #${id} menjadi "${nilai.nama_asrama}"`, 'ASRAMA');
    res.redirect('/asrama?msg=' + encodeURIComponent('Asrama berhasil diubah.'));
});

// Proses Hapus Asrama (ditolak jika masih ada santri)
router.post('/asrama/:id/hapus', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/asrama');

    const jumlahSantri = await prisma.santri.count({ where: { idAsrama: id } });
    if (jumlahSantri > 0) {
        return res.redirect('/asrama?error=' + encodeURIComponent(
            `Asrama ini masih ditempati ${jumlahSantri} santri. Pindahkan/ubah asrama santri terlebih dahulu.`
        ));
    }

    const hasil = await prisma.asrama.deleteMany({ where: { idAsrama: id } });
    if (hasil.count === 0) {
        return res.redirect('/asrama?error=' + encodeURIComponent('Asrama tidak ditemukan.'));
    }

    await logAktivitas(req.session.id_petugas, 'HAPUS_ASRAMA', `Menghapus asrama #${id}`, 'ASRAMA');
    res.redirect('/asrama?msg=' + encodeURIComponent('Asrama berhasil dihapus.'));
});

module.exports = router;