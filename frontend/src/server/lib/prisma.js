const { PrismaClient } = require('@prisma/client');

function getRuntimeDatabaseUrl(databaseUrl) {
  if (!databaseUrl || !/^postgres(?:ql)?:/i.test(databaseUrl)) return databaseUrl;

  const usePgBouncer =
    process.env.PRISMA_PGBOUNCER === 'true' ||
    (process.env.NODE_ENV === 'production' && process.env.PRISMA_PGBOUNCER !== 'false');

  if (!usePgBouncer || /(?:[?&])pgbouncer=/i.test(databaseUrl)) return databaseUrl;
  return `${databaseUrl}${databaseUrl.includes('?') ? '&' : '?'}pgbouncer=true`;
}

const globalForPrisma = globalThis;

function createPrismaClient() {
  const databaseUrl = getRuntimeDatabaseUrl(process.env.DATABASE_URL);
  return databaseUrl
    ? new PrismaClient({ datasources: { db: { url: databaseUrl } } })
    : new PrismaClient();
}

const prisma = globalForPrisma.__photoboothPrisma || createPrismaClient();

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__photoboothPrisma = prisma;
}

module.exports = prisma;
