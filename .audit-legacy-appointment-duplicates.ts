import prisma from "./lib/prisma";

async function main() {
  const total = await prisma.appointment.count();

  const linked = await prisma.appointment.count({
    where: { stripeCheckoutSessionId: { not: null } },
  });

  const duplicates = await prisma.$queryRaw<
    Array<{ sessionId: string; count: number }>
  >`
    SELECT "stripeCheckoutSessionId" AS "sessionId",
           COUNT(*)::int AS count
    FROM "Appointment"
    WHERE "stripeCheckoutSessionId" IS NOT NULL
    GROUP BY "stripeCheckoutSessionId"
    HAVING COUNT(*) > 1
    ORDER BY count DESC
  `;

  console.log({ totalAppointments: total, appointmentsWithStripeSession: linked });
  console.log("Duplicate Stripe session IDs:", duplicates);
}

main()
  .catch((error) => {
    console.error("Appointment duplicate audit failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
