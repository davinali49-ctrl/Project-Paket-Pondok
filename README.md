# Sistem Pengelolaan Paket Santri

Aplikasi web untuk petugas pondok dalam mengelola informasi paket yang diterima santri.
Petugas login, melihat daftar paket beserta santri pemilik, ekspedisi, tanggal penerimaan,
status pengambilan, serta melakukan tambah/ubah/hapus paket dan pengambilan.

## Teknologi

- **Backend:** Node.js + Express 5 (CommonJS)
- **View:** EJS
- **Database:** MySQL/MariaDB (`mysql2`)
- **Login:** `bcryptjs` + `express-session`
- **Konfigurasi:** `dotenv`

## Persyaratan

- Node.js (versi yang mendukung Express 5)
- MySQL/MariaDB (misalnya via XAMPP)

## Langkah Instalasi

1. **Buat & impor database**

   ```bash
   mysql -u root -p < database/schema.sql
   ```

   Skema juga tersedia di `database/schema.sql` (8 tabel).

   **Jika sudah punya database versi lama (berisi data), jangan impor ulang.**
   Backup dulu, lalu jalankan migrasi berikut sesuai kondisi database:
   - `database/migrasi_normalisasi.sql` — jika kolom `santri.asrama` / `paket.ekspedisi`
     masih bertipe varchar (belum menjadi foreign key).
   - `database/migrasi_perubahan_laporan.sql` — jika tabel belum memiliki atribut revisi:
     `asrama.pembimbing_asrama`, `no_hp_pembimbing`, `kapasitas`; `santri.no_hp`,
     `jenis_kelamin`, `keterangan`; `petugas.no_hp`, `status_aktif`;
     `ekspedisi.no_telepon`, `alamat`, `status_aktif`; `pengambilan.id_petugas`;
     `pengumuman.id_petugas`, `status_pengumuman`; `riwayat_aktivitas.modul`.

   ```bash
   mysqldump -u root --databases db_paket_santri > backup.sql
   mysql -u root db_paket_santri < database/migrasi_perubahan_laporan.sql
   ```

2. **Install dependensi**

   ```bash
   npm install
   ```

3. **Siapkan variabel lingkungan**

   ```bash
   cp .env.example .env
   ```

   Lalu sesuaikan nilai `DB_*` dan `DATABASE_URL` sesuai konfigurasi MySQL kamu, dan ganti
   `SESSION_SECRET` dengan string acak (contoh: hasil dari
   `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
   `DATABASE_URL` memakai format `mysql://USER:PASSWORD@HOST:PORT/NAMA_DATABASE`.
   Jika password berisi karakter khusus, URL-encode password tersebut.

   Setelah itu, generate Prisma Client:

   ```bash
   npm run db:generate
   ```

   Perintah ini memakai `DATABASE_URL` jika ada; jika belum diisi, nilai `DB_*`
   dipakai sebagai fallback sehingga tetap bisa dijalankan.

4. **Buat akun petugas pertama**

   ```bash
   node reset_password.js <username> <password> <nama_petugas>
   # contoh:
   node reset_password.js Davin 123456 "Muhammad Davin Ali Fikri"
   ```

5. **Jalankan aplikasi**

   ```bash
   npm start
   # atau
   node app.js
   ```

   Buka `http://localhost:3000`.

## Fitur

- Login & logout petugas (sesi + bcrypt)
- Dashboard daftar paket masuk dengan status pengambilan
- Pencarian & filter dashboard (nama paket, no. resi, santri, asrama, status, ekspedisi)
- Identifikasi penerima (menghubungkan paket tanpa santri ke santri pemilik)
- Batal ambil (membatalkan status pengambilan)
- Tambah / ubah / hapus paket
- Tandai paket sudah diambil (mandiri / diwakilkan)
- Kelola data santri (no. HP, jenis kelamin, keterangan) & kelola master asrama
  (pembimbing, no. HP pembimbing, kapasitas, keterangan)
- Pengumuman otomatis: daftar paket yang belum diambil + salin teks untuk grup WhatsApp
- Halaman riwayat aktivitas petugas (`riwayat_aktivitas`)
- Normalisasi relasi: `santri.id_asrama` & `paket.id_ekspedisi` (foreign key)

## Diagram ERD

Relasi foreign key mengikuti `database/schema.sql`.

```mermaid
erDiagram
    PETUGAS ||--o{ PAKET : "mencatat"
    PETUGAS ||--o{ PENGAMBILAN : "memproses"
    PETUGAS ||--o{ PENGUMUMAN : "membuat"
    PETUGAS ||--o{ RIWAYAT_AKTIVITAS : "memiliki"
    ASRAMA ||--o{ SANTRI : "menampung"
    SANTRI ||--o{ PAKET : "penerima"
    EKSPEDISI ||--o{ PAKET : "mengirim"
    PAKET ||--o| PENGAMBILAN : "diambil"
    PAKET ||--o{ PENGUMUMAN : "diumumkan"
```

## Arsitektur Data (Hybrid)

Aplikasi memakai dua lapisan akses data:

- **Prisma ORM** untuk CRUD sehari-hari: `routes/asrama.js`, `routes/santri.js`, dan
  `routes/paket.js` (termasuk tandai ambil, batal ambil, dan identifikasi penerima).
  `prisma/schema.prisma` memetakan tabel yang sudah ada lewat `@@map`/`@map`, jadi tidak perlu
  mengubah struktur database.
- **`mysql2` (SQL langsung)** untuk query laporan/filter yang kompleks: dashboard di `app.js`
  (pencarian, filter, `JOIN`, `CASE`), login (`routes/auth.js`), pengumuman
  (`routes/pengumuman.js`), serta riwayat (`routes/riwayat.js`, `utils/aktivitas.js`).

`config/prisma.js` membuat Prisma Client. Untuk koneksi aplikasi **dan perintah CLI**
(`npm run db:generate`, `npm run db:studio`), konfigurasi `DB_*` lama tetap digunakan sebagai
fallback jika `DATABASE_URL` belum diisi. Pemanggilan `npx prisma ...` langsung tetap memerlukan
`DATABASE_URL` di `.env`.

Karena `mysql2` dan Prisma membaca `DATETIME` MySQL dengan cara berbeda, `utils/tanggal.js`
menyamakan konversinya supaya input `datetime-local` dan tampilan jam tidak bergeser.

Jalankan `npm run db:generate` setelah instalasi atau perubahan `schema.prisma` untuk membuat
Prisma Client. `npm run db:studio` membuka GUI database dan memerlukan `DATABASE_URL` valid.
Schema Prisma hanya memetakan struktur yang sudah ada: jangan jalankan `prisma db push` pada
database yang sudah berisi data. Perubahan struktur database tetap mengikuti file SQL/migrasi
yang disiapkan.

> Tabel latihan `pengumuman_paket` tidak dipakai aplikasi. File SQL-nya sudah dipindahkan ke
> folder latihan terpisah di luar repo (`C:\xampp\htdocs\prisma-latihan`).

> **Migrasi database lama:** jika sudah punya database versi lama, jalankan migrasi sekali
> setelah *backup*: `database/migrasi_normalisasi.sql` (jika kolom `asrama`/`ekspedisi` masih
> berupa teks) lalu `database/migrasi_perubahan_laporan.sql` (menambahkan atribut revisi,
> seperti data pembimbing asrama, no. HP santri, dan `riwayat_aktivitas.modul`).
> Script normalisasi akan mengisi tabel master `asrama` & `ekspedisi` dari data lama,
> memetakan relasi, menambahkan foreign key, lalu menghapus kolom teks lama.

## Struktur Utama

```
app.js                  Entry point & konfigurasi Express
config/database.js      Koneksi MySQL (dibaca dari .env)
middleware/auth.js      Middleware proteksi halaman (requireLogin)
routes/auth.js          Login & logout
routes/paket.js         CRUD paket + tandai pengambilan, identifikasi, batal ambil (Prisma)
routes/santri.js        CRUD santri (relasi asrama, Prisma)
routes/asrama.js        CRUD master asrama (Prisma)
routes/pengumuman.js    Pengumuman otomatis (paket belum diambil + salin WhatsApp, SQL)
routes/riwayat.js       Riwayat aktivitas petugas (SQL)
utils/aktivitas.js      Pencatat riwayat aktivitas (SQL)
utils/tanggal.js        Penyelaras DATETIME mysql2 <-> Prisma
utils/validasi.js       Validasi input form
tests/                  Test otomatis (node:test)
views/                  Template EJS
database/schema.sql     Skema database (struktur ternormalisasi)
database/migrasi_normalisasi.sql  Migrasi database lama ke struktur FK
database/migrasi_perubahan_laporan.sql  Migrasi atribut revisi laporan
prisma/schema.prisma   Model Prisma untuk tabel database
config/prisma.js       Prisma Client
config/prisma-env.js   Fallback DATABASE_URL dari konfigurasi DB_*
scripts/prisma-cli.js  Pembungkus Prisma CLI agar fallback DB_* berlaku
reset_password.js       CLI pembuat/reset akun petugas
```