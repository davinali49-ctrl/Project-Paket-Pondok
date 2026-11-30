// mysql2 mengembalikan DATETIME MySQL sebagai Date "jam dinding" lokal,
// sedangkan Prisma membaca DATETIME yang sama sebagai UTC. Helper ini
// menyamakan keduanya supaya input datetime-local dan tampilan tidak bergeser.

// Dari string datetime-local (jam dinding lokal) -> Date untuk Prisma.
function datePrismaDariInput(value) {
    if (!value) return null;
    const teks = String(value).trim().replace(' ', 'T');
    const denganZona = /(Z|[+-]\d{2}:\d{2})$/.test(teks) ? teks : `${teks}Z`;
    return new Date(denganZona);
}

// Waktu sekarang (jam dinding lokal) -> Date untuk Prisma, setara dengan NOW() MySQL.
function datePrismaSekarang() {
    const sekarang = new Date();
    return new Date(sekarang.getTime() - sekarang.getTimezoneOffset() * 60000);
}

// Dari Date Prisma -> Date yang getter lokalnya sama dengan jam dinding di database.
function dateLokalDariPrisma(value) {
    if (!value) return null;
    return new Date(value.getTime() + value.getTimezoneOffset() * 60000);
}

module.exports = { datePrismaDariInput, datePrismaSekarang, dateLokalDariPrisma };
