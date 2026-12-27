/* eslint-disable @typescript-eslint/no-require-imports */
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
async function main() {
  const password = process.env.NEW_PASSWORD;
  if (!password) throw new Error('NEW_PASSWORD is required');
  const rounds = Number(process.env.BCRYPT_ROUNDS || 10);
  const hash = await bcrypt.hash(password, rounds);
  const user = await prisma.user.update({
    where: { email: 'admin@krikbuzz.test' },
    data: { passwordHash: hash },
  });
  console.log(JSON.stringify({ updated: user.email, role: user.role }));
}
main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
