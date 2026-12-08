const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { requireLogin } = require('../middleware/auth');
const { logAktivitas } = require('../utils/aktivitas');
const { datePrismaDariInput, datePrismaSekarang, dateLokalDariPrisma } = require('../utils/tanggal');
const { teks, idPositif, idOpsional, tanggalDiterima, pertama } = require('../utils/validasi');

// Semua route paket hanya boleh diakses setelah login
router.use(requireLogin);

const JENIS_PENGAMBILAN = ['AMBIL_SENDIRI', 'DIWAKILKAN'];

// Data pendukung untuk form: daftar santri & daftar ekspedisi (tabel master)
async function dataForm() {
    const daftarSantri = await prisma.santri.findMany({
        orderBy: { namaSantri: 'asc' },
        include: { asrama: true }
    });
    const santri = daftarSantri.map((s) => ({
        id_santri: s.idSantri,
        nama_santri: s.namaSantri,
        nama_asrama: s.asrama ? s.asrama.namaAsrama : '-'
    }));

    const daftarEkspedisi = await prisma.ekspedisi.findMany({
        select: { idEkspedisi: true, namaEkspedisi: true },
        orderBy: { namaEkspedisi: 'asc' }
    });
    const ekspedisi = daftarEkspedisi.map((e) => ({
        id_ekspedisi: e.idEkspedisi,
        nama_ekspedisi: e.namaEkspedisi
    }));

    return { santri, ekspedisi };
}

function ambilNilai(body) {
    return {
        no_resi: (body.no_resi || '').trim(),
        nama_pada_paket: (body.nama_pada_paket || '').trim(),
        ekspedisi: (body.ekspedisi || '').trim(),
        tanggal_diterima: (body.tanggal_diterima || '').trim(),
        keterangan: (body.keterangan || '').trim(),
        id_santri: body.id_santri || ''
    };
}

function cekValidasi(nilai) {
    const santri = idOpsional(nilai.id_santri, 'Santri pemilik');
    return pertama(
        teks(nilai.nama_pada_paket, { nama: 'Nama pada paket', max: 100, wajib: true }),
        teks(nilai.no_resi, { nama: 'No. resi', max: 100 }),
        idPositif(nilai.ekspedisi, 'Ekspedisi'),
        tanggalDiterima(nilai.tanggal_diterima),
        santri.error,
        teks(nilai.keterangan, { nama: 'Keterangan', max: 1000 })
    );
}

async function cekRelasi(nilai) {
    const ekspedisi = await prisma.ekspedisi.findUnique({
        where: { idEkspedisi: Number(nilai.ekspedisi) },
        select: { idEkspedisi: true }
    });
    if (!ekspedisi) return 'Ekspedisi tidak ditemukan.';

    const idSantri = idOpsional(nilai.id_santri, 'Santri pemilik').nilai;
    if (idSantri) {
        const santri = await prisma.santri.findUnique({
            where: { idSantri },
            select: { idSantri: true }
        });
        if (!santri) return 'Santri pemilik tidak ditemukan.';
    }
    return null;
}

function keDataPaket(paket) {
    return {
        id_paket: paket.idPaket,
        no_resi: paket.noResi,
        nama_pada_paket: paket.namaPadaPaket,
        id_santri: paket.idSantri,
        id_petugas: paket.idPetugas,
        id_ekspedisi: paket.idEkspedisi,
        tanggal_diterima: dateLokalDariPrisma(paket.tanggalDiterima),
        keterangan: paket.keterangan
    };
}

// Form Tambah Paket
router.get('/paket/tambah', async (req, res) => {
    const { santri, ekspedisi } = await dataForm();
    res.render('paket/form', { mode: 'tambah', paket: null, santri, ekspedisi, error: null, nilai: null });
});

// Simpan Paket Baru
router.post('/paket', async (req, res) => {
    const nilai = ambilNilai(req.body);
    let error = cekValidasi(nilai);
    if (!error) error = await cekRelasi(nilai);

    if (error) {
        const { santri, ekspedisi } = await dataForm();
        return res.status(400).render('paket/form', {
            mode: 'tambah', paket: null, santri, ekspedisi, error, nilai
        });
    }

    const idSantri = idOpsional(nilai.id_santri, 'Santri pemilik').nilai;
    const idEkspedisi = Number(nilai.ekspedisi);
    const hasil = await prisma.paket.create({
        data: {
            noResi: nilai.no_resi || null,
            namaPadaPaket: nilai.nama_pada_paket,
            idSantri,
            idPetugas: req.session.id_petugas,
            idEkspedisi,
            tanggalDiterima: datePrismaDariInput(nilai.tanggal_diterima),
            keterangan: nilai.keterangan || null
        }
    });

    await logAktivitas(req.session.id_petugas, 'TAMBAH_PAKET', `Menambahkan paket #${hasil.idPaket} untuk "${nilai.nama_pada_paket}"`, 'PAKET');
    res.redirect('/dashboard?msg=' + encodeURIComponent('Paket berhasil ditambahkan.'));
});

// Form Edit Paket
router.get('/paket/:id/edit', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/dashboard');

    const paket = await prisma.paket.findUnique({ where: { idPaket: id } });
    if (!paket) return res.status(404).send('Paket tidak ditemukan.');

    const { santri, ekspedisi } = await dataForm();
    res.render('paket/form', { mode: 'edit', paket: keDataPaket(paket), santri, ekspedisi, error: null, nilai: null });
});

// Proses Ubah Paket
router.post('/paket/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/dashboard');

    const nilai = ambilNilai(req.body);
    let error = cekValidasi(nilai);
    if (!error) error = await cekRelasi(nilai);

    if (error) {
        const { santri, ekspedisi } = await dataForm();
        return res.status(400).render('paket/form', {
            mode: 'edit',
            paket: { id_paket: id, ...nilai },
            santri, ekspedisi, error, nilai
        });
    }

    const idSantri = idOpsional(nilai.id_santri, 'Santri pemilik').nilai;
    const idEkspedisi = Number(nilai.ekspedisi);
    await prisma.paket.update({
        where: { idPaket: id },
        data: {
            noResi: nilai.no_resi || null,
            namaPadaPaket: nilai.nama_pada_paket,
            idSantri,
            idEkspedisi,
            tanggalDiterima: datePrismaDariInput(nilai.tanggal_diterima),
            keterangan: nilai.keterangan || null
        }
    });

    await logAktivitas(req.session.id_petugas, 'UBAH_PAKET', `Mengubah paket #${id}`, 'PAKET');
    res.redirect('/dashboard?msg=' + encodeURIComponent('Paket berhasil diubah.'));
});

// Proses Tandai Paket Sudah Diambil
router.post('/paket/:id/ambil', async (req, res) => {
    const id = Number(req.params.id);
    const namaPengambil = (req.body.nama_pengambil || '').trim();
    const jenisPengambilan = (req.body.jenis_pengambilan || '').trim();

    if (!Number.isInteger(id) || !namaPengambil || !JENIS_PENGAMBILAN.includes(jenisPengambilan)) {
        return res.redirect('/dashboard?msg=' + encodeURIComponent('Data pengambilan tidak lengkap.'));
    }

    const paket = await prisma.paket.findUnique({
        where: { idPaket: id },
        select: { idPaket: true }
    });
    if (!paket) {
        return res.redirect('/dashboard?msg=' + encodeURIComponent('Paket tidak ditemukan.'));
    }

    try {
        await prisma.pengambilan.create({
            data: {
                idPaket: id,
                idPetugas: req.session.id_petugas,
                namaPengambil,
                jenisPengambilan,
                tanggalDiambil: datePrismaSekarang()
            }
        });
        await logAktivitas(req.session.id_petugas, 'TANDAI_DIAMBIL', `Paket #${id} diambil oleh ${namaPengambil} (${jenisPengambilan})`, 'PENGAMBILAN');
        res.redirect('/dashboard?msg=' + encodeURIComponent('Paket berhasil ditandai sudah diambil.'));
    } catch (error) {
        if (error.code === 'P2002') {
            return res.redirect('/dashboard?msg=' + encodeURIComponent('Paket ini sudah tercatat diambil.'));
        }
        throw error;
    }
});

// Proses Identifikasi Penerima (menghubungkan paket ke santri pemilik)
router.post('/paket/:id/identifikasi', async (req, res) => {
    const id = Number(req.params.id);
    const idSantri = req.body.id_santri ? Number(req.body.id_santri) || null : null;

    if (!Number.isInteger(id) || !idSantri) {
        return res.redirect('/dashboard?msg=' + encodeURIComponent('Pilih santri terlebih dahulu.'));
    }

    const [paket, santri] = await Promise.all([
        prisma.paket.findUnique({ where: { idPaket: id }, select: { idPaket: true } }),
        prisma.santri.findUnique({ where: { idSantri }, select: { idSantri: true } })
    ]);
    if (!paket) return res.redirect('/dashboard?msg=' + encodeURIComponent('Paket tidak ditemukan.'));
    if (!santri) return res.redirect('/dashboard?msg=' + encodeURIComponent('Santri tidak ditemukan.'));

    await prisma.paket.update({
        where: { idPaket: id },
        data: { idSantri }
    });
    await logAktivitas(req.session.id_petugas, 'IDENTIFIKASI_PENERIMA', `Paket #${id} dihubungkan ke santri #${idSantri}`, 'PAKET');
    res.redirect('/dashboard?msg=' + encodeURIComponent('Paket berhasil dihubungkan ke santri.'));
});

// Proses Batal Pengambilan (DEViasi dari Business Rule 10, keputusan pengguna)
router.post('/paket/:id/batal-ambil', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/dashboard');

    const hasil = await prisma.pengambilan.deleteMany({ where: { idPaket: id } });
    await logAktivitas(req.session.id_petugas, 'BATAL_DIAMBIL', `Membatalkan status diambil paket #${id}`, 'PENGAMBILAN');

    if (hasil.count === 0) {
        return res.redirect('/dashboard?msg=' + encodeURIComponent('Paket tidak punya catatan diambil.'));
    }
    res.redirect('/dashboard?msg=' + encodeURIComponent('Status pengambilan paket dibatalkan.'));
});

// Proses Hapus Paket (hapus pengambilan terlebih dahulu karena FK tanpa CASCADE)
router.post('/paket/:id/hapus', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.redirect('/dashboard');

    await prisma.pengambilan.deleteMany({ where: { idPaket: id } });
    const hasil = await prisma.paket.deleteMany({ where: { idPaket: id } });

    await logAktivitas(req.session.id_petugas, 'HAPUS_PAKET', `Menghapus paket #${id}`, 'PAKET');
    if (hasil.count === 0) {
        return res.redirect('/dashboard?msg=' + encodeURIComponent('Paket tidak ditemukan.'));
    }
    res.redirect('/dashboard?msg=' + encodeURIComponent('Paket berhasil dihapus.'));
});

module.exports = router;
