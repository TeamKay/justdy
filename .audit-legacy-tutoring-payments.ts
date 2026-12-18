import prisma from "./lib/prisma";

async function main() {
  console.log("\n=== LEGACY TUTORING PAYMENT AUDIT ===");

  const appointmentCount = await prisma.appointment.count();

  const linkedAppointments = await prisma.appointment.count({
    where: {
      stripeCheckoutSessionId: { not: null },
    },
  });

  const duplicateSessions = await prisma.$queryRaw<
    Array<{
      sessionId: string;
      count: bigint;
    }>
  >`
    SELECT
      "stripeCheckoutSessionId" AS "sessionId",
      COUNT(*) AS "count"
    FROM "Appointment"
    WHERE "stripeCheckoutSessionId" IS NOT NULL
    GROUP BY "stripeCheckoutSessionId"
    HAVING COUNT(*) > 1
    ORDER BY COUNT(*) DESC
  `;

  console.log({
    appointmentCount,
    linkedAppointments,
    duplicateSessionCount: duplicateSessions.length,
    duplicateSessions: duplicateSessions.map((item) => ({
      sessionId: item.sessionId,
      count: Number(item.count),
    })),
  });

  const transactionCount = await prisma.transaction.count();

  const linkedTransactions = await prisma.transaction.count({
    where: {
      stripeSessionId: { not: null },
    },
  });

  console.log({
    transactionCount,
    linkedTransactions,
  });
}

main()
  .catch((error) => {
    console.error("Legacy payment audit failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
