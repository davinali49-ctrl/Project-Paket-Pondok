const { pastikanDatabaseUrl } = require('./prisma-env');
pastikanDatabaseUrl();

const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

module.exports = prisma;
