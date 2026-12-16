import Stripe from "stripe";
import prisma from "@/lib/prisma";
import {
  CAPABILITIES,
  hasCapability,
} from "@/lib/auth/capabilities";

/**
 * Finalizes a paid universal tutoring Checkout Session.
 *
 * Canonical payment flow:
 *
 * Stripe paid
 *   ↓
 * Transaction = Paid
 *   ↓
 * Booking = Scheduled
 *   ↓
 * TutoringSession = SCHEDULED
 *   ↓
 * Whiteboard = created
 *
 * All canonical database records are finalized inside one serializable
 * transaction so a successful payment does not leave the booking partially
 * finalized.
 *
 * Daily video rooms are intentionally NOT created here.
 * The video room is created lazily when the learner or tutor joins.
 */
export async function processUniversalTutoringBooking(
  session: Stripe.Checkout.Session,
) {
  const bookingId = session.metadata?.bookingId;

  if (!bookingId) {
    throw new Error("Tutoring checkout is missing bookingId.");
  }

  if (session.metadata?.checkoutType !== "TUTORING") {
    return false;
  }

  // ============================================================
  // PAYMENT VERIFICATION
  // ============================================================

  if (session.payment_status !== "paid") {
    console.warn("TUTORING CHECKOUT HAS NOT BEEN PAID:", {
      sessionId: session.id,
      bookingId,
      paymentStatus: session.payment_status,
    });

    return true;
  }

  // ============================================================
  // LOAD BOOKING
  // ============================================================

  const booking = await prisma.booking.findUnique({
    where: {
      id: bookingId,
    },

    include: {
      student: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },

      educator: {
        select: {
          id: true,
          name: true,
          email: true,
          status: true,
          teachingProfile: {
            select: {
              verificationStatus: true,
              hourlyRate: true,
              currency: true,
            },
          },
        },
      },

      service: {
        select: {
          id: true,
          title: true,
          price: true,
          currency: true,
        },
      },

      availability: {
        select: {
          id: true,
          startTime: true,
          endTime: true,
          status: true,
        },
      },
    },
  });

  if (!booking) {
    throw new Error(`Tutoring booking ${bookingId} was not found.`);
  }

  // ============================================================
  // STRIPE SESSION VERIFICATION
  // ============================================================

  if (booking.stripeSessionId && booking.stripeSessionId !== session.id) {
    throw new Error(
      "Booking is already associated with another Stripe checkout session.",
    );
  }

  // ============================================================
  // METADATA VERIFICATION
  // ============================================================

  if (session.metadata?.studentId !== booking.studentId) {
    throw new Error("Stripe student metadata does not match booking.");
  }

  if (session.metadata?.educatorId !== booking.educatorId) {
    throw new Error("Stripe educator metadata does not match booking.");
  }

  const stripeAvailabilityId = session.metadata?.availabilityId?.trim() || null;

  const stripeServiceId = session.metadata?.serviceId?.trim() || null;

  if (stripeAvailabilityId !== (booking.availabilityId ?? null)) {
    throw new Error("Stripe availability metadata does not match booking.");
  }

  if (stripeServiceId !== (booking.serviceId ?? null)) {
    throw new Error("Stripe service metadata does not match booking.");
  }

  // ============================================================
  // IDEMPOTENT PAYMENT HANDLING
  //
  // Check terminal booking states before requiring payment snapshots.
  // This preserves safe retries for bookings finalized before snapshots
  // were introduced.
  // ============================================================

  if (booking.status === "Scheduled") {
    /*
     * The booking is already finalized.
     *
     * This can happen when both the Stripe webhook and the browser
     * return path reach the finalizer. Do not create another payment
     * transaction or another session.
     */
    return true;
  }

  if (booking.status === "Cancelled" || booking.status === "Completed") {
    console.warn("Ignoring payment for closed tutoring booking:", {
      bookingId: booking.id,
      status: booking.status,
    });

    return true;
  }

  // ============================================================
  // PAYMENT SNAPSHOT VERIFICATION
  //
  // The booking snapshot is authoritative. Do not recalculate against
  // the tutor's current rate or the service's current price because
  // either may have changed since checkout was created.
  // ============================================================

  if (
    booking.paymentAmount == null ||
    !Number.isInteger(booking.paymentAmount) ||
    booking.paymentAmount <= 0
  ) {
    throw new Error(
      `Tutoring booking ${booking.id} has no valid payment amount snapshot.`,
    );
  }

  if (!booking.paymentCurrency?.trim()) {
    throw new Error(
      `Tutoring booking ${booking.id} has no payment currency snapshot.`,
    );
  }

  const expectedCurrency = booking.paymentCurrency.toLowerCase();

  if (session.amount_total !== booking.paymentAmount) {
    throw new Error(
      `Tutoring payment amount mismatch for booking ${booking.id}.`,
    );
  }

  if (session.currency?.toLowerCase() !== expectedCurrency) {
    throw new Error(
      `Tutoring payment currency mismatch for booking ${booking.id}.`,
    );
  }

  // ============================================================
  // VERIFY EDUCATOR
  // ============================================================

const tutorCanTeach = await hasCapability(
  booking.educator.id,
  CAPABILITIES.TUTOR,
);

if (!tutorCanTeach) {
  throw new Error(
    "Educator is no longer authorized to provide tutoring.",
  );
}

  // ============================================================
  // COMPLETE PAYMENT + BOOKING ATOMICALLY
  // ============================================================

  await prisma.$transaction(
    async (tx) => {
      const currentBooking = await tx.booking.findUnique({
        where: {
          id: booking.id,
        },

        select: {
          id: true,
          status: true,
          stripeSessionId: true,
          availabilityId: true,
          studentId: true,
          educatorId: true,
          serviceId: true,
          startTime: true,
          endTime: true,
          subject: true,
          description: true,
          paymentAmount: true,
          paymentCurrency: true,
        },
      });

      if (!currentBooking) {
        throw new Error("Booking disappeared during payment processing.");
      }

      // Another Stripe session cannot take over this booking.
      if (
        currentBooking.stripeSessionId &&
        currentBooking.stripeSessionId !== session.id
      ) {
        throw new Error("Booking belongs to another Stripe session.");
      }

      /*
       * If another concurrent finalizer already completed this booking,
       * this transaction can safely finish without creating duplicate
       * records.
       */
      if (currentBooking.status === "Scheduled") {
        return;
      }

      // Recheck tutor eligibility inside the transaction.
        // This prevents a role, account status, or verification change
        // between the initial check and booking finalization.
        const currentEducator = await tx.user.findUnique({
          where: {
            id: currentBooking.educatorId,
          },
          select: {
            role: true,
            status: true,
            teachingProfile: {
              select: {
                verificationStatus: true,
              },
            },
          },
        });

        const educatorCanStillTutor =
          currentEducator?.status === "Active" &&
          (currentEducator.role === "TUTOR" ||
            currentEducator.role === "ADMIN") &&
          currentEducator.teachingProfile?.verificationStatus === "Verified";

        if (!educatorCanStillTutor) {
          throw new Error(
            "Educator is no longer authorized to provide tutoring.",
          );
        }

      // Recheck the payment snapshot inside the transaction so the
      // amount and currency validated here are the values currently
      // persisted on the booking being finalized.
      if (
        currentBooking.paymentAmount == null ||
        !Number.isInteger(currentBooking.paymentAmount) ||
        currentBooking.paymentAmount <= 0
      ) {
        throw new Error("Booking has no valid payment amount snapshot.");
      }

      if (!currentBooking.paymentCurrency?.trim()) {
        throw new Error("Booking has no payment currency snapshot.");
      }

      if (session.amount_total !== currentBooking.paymentAmount) {
        throw new Error(
          "Stripe amount does not match the booking payment snapshot.",
        );
      }

      if (
        session.currency?.toLowerCase() !==
        currentBooking.paymentCurrency.toLowerCase()
      ) {
        throw new Error(
          "Stripe currency does not match the booking payment snapshot.",
        );
      }

      // ----------------------------------------------------------
      // LOCK AVAILABILITY
      // ----------------------------------------------------------

      if (currentBooking.availabilityId) {
        await tx.$queryRaw`
          SELECT id
          FROM "Availability"
          WHERE id = ${currentBooking.availabilityId}
          FOR UPDATE
        `;
      }

      // ----------------------------------------------------------
      // VERIFY AVAILABILITY + REQUESTED INTERVAL
      //
      // Find Tutor bookings leave the teacher's availability window
      // in Available state. The Booking reserves the exact requested
      // interval.
      //
      // Service bookings continue to reserve the availability as
      // Booked.
      // ----------------------------------------------------------

      if (currentBooking.availabilityId) {
        const currentAvailability = await tx.availability.findUnique({
          where: {
            id: currentBooking.availabilityId,
          },

          select: {
            id: true,
            startTime: true,
            endTime: true,
            status: true,
          },
        });

        if (!currentAvailability) {
          throw new Error("Tutoring availability no longer exists.");
        }

        if (!currentAvailability.startTime || !currentAvailability.endTime) {
          throw new Error(
            "Tutoring availability is not a concrete bookable slot.",
          );
        }

        if (
          currentBooking.startTime < currentAvailability.startTime ||
          currentBooking.endTime > currentAvailability.endTime
        ) {
          throw new Error(
            "The tutoring booking is outside the educator's availability.",
          );
        }
        // A service booking should already have reserved the slot.
        if (
          currentBooking.serviceId &&
          currentAvailability.status !== "Booked"
        ) {
          throw new Error(
            "Tutoring availability is not reserved for this booking.",
          );
        }

        // Find Tutor bookings may use an Available or Booked window,
        // provided the exact requested interval is not occupied.
        if (
          !currentBooking.serviceId &&
          !["Available", "Booked"].includes(currentAvailability.status)
        ) {
          throw new Error("Tutoring availability is no longer available.");
        }

        // --------------------------------------------------------
        // PREVENT OVERLAPPING BOOKINGS
        // --------------------------------------------------------

        const conflictingBooking = await tx.booking.findFirst({
          where: {
            id: {
              not: currentBooking.id,
            },

            educatorId: currentBooking.educatorId,

            status: {
              in: ["PendingPayment", "Scheduled"],
            },

            startTime: {
              lt: currentBooking.endTime,
            },

            endTime: {
              gt: currentBooking.startTime,
            },
          },

          select: {
            id: true,
          },
        });

        if (conflictingBooking) {
          throw new Error(
            "The tutoring time is no longer available because another booking overlaps it.",
          );
        }
      }

      // ----------------------------------------------------------
      // RECORD THE PAYMENT
      // ----------------------------------------------------------
      //
      // Transaction.stripeSessionId has a database unique constraint.
      // Look up the existing transaction before creating one so webhook
      // retries can reuse the same payment record.
      // ----------------------------------------------------------

      const existingTransaction = await tx.transaction.findFirst({
        where: {
          stripeSessionId: session.id,
        },

        select: {
          id: true,
          userId: true,
        },
      });

      if (existingTransaction) {
        if (
          existingTransaction.userId &&
          existingTransaction.userId !== currentBooking.studentId
        ) {
          throw new Error("Stripe transaction belongs to another user.");
        }

        await tx.transaction.update({
          where: {
            id: existingTransaction.id,
          },

          data: {
            userId: currentBooking.studentId,
            amount: session.amount_total ?? 0,

            stripePaymentIntentId:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : null,

            status: "Paid",
          },
        });
      } else {
        await tx.transaction.create({
          data: {
            userId: currentBooking.studentId,
            amount: session.amount_total ?? 0,
            stripeSessionId: session.id,

            stripePaymentIntentId:
              typeof session.payment_intent === "string"
                ? session.payment_intent
                : null,

            status: "Paid",
          },
        });
      }

      // ----------------------------------------------------------
      // MARK BOOKING AS PAID + SCHEDULED
      // ----------------------------------------------------------

      await tx.booking.update({
        where: {
          id: currentBooking.id,
        },

        data: {
          status: "Scheduled",
          stripeSessionId: session.id,

          paymentIntentId:
            typeof session.payment_intent === "string"
              ? session.payment_intent
              : null,
        },
      });

      // ----------------------------------------------------------
      // CREATE / ENSURE CANONICAL TUTORING SESSION
      // ----------------------------------------------------------
      //
      // TutoringSession.bookingId is unique, so this is idempotent.
      //
      // IMPORTANT:
      // This is intentionally inside the same transaction as the
      // payment and Booking update.
      // ----------------------------------------------------------

      await tx.tutoringSession.upsert({
        where: {
          bookingId: currentBooking.id,
        },

        create: {
          bookingId: currentBooking.id,
          learnerId: currentBooking.studentId,
          educatorId: currentBooking.educatorId,
          serviceId: currentBooking.serviceId,
          scheduledStart: currentBooking.startTime,
          scheduledEnd: currentBooking.endTime,
          status: "SCHEDULED",
          topic: currentBooking.subject,
          tutorNotes: currentBooking.description,
        },

        update: {
          learnerId: currentBooking.studentId,
          educatorId: currentBooking.educatorId,
          serviceId: currentBooking.serviceId,
          scheduledStart: currentBooking.startTime,
          scheduledEnd: currentBooking.endTime,
          status: "SCHEDULED",
          topic: currentBooking.subject,
          tutorNotes: currentBooking.description,
        },
      });

      // ----------------------------------------------------------
      // CREATE / ENSURE CANONICAL WHITEBOARD
      // ----------------------------------------------------------
      //
      // Whiteboard.bookingId is unique, so this is also idempotent.
      //
      // The whiteboard is created as database state only. It does not
      // open automatically when the video call starts.
      // ----------------------------------------------------------

      await tx.whiteboard.upsert({
        where: {
          bookingId: currentBooking.id,
        },

        create: {
          userId: currentBooking.studentId,
          bookingId: currentBooking.id,
          isStandalone: false,
          name: "Session Whiteboard",

          data: {
            version: 1,
            pages: [],
            currentPageIndex: 0,
          },
        },

        update: {},
      });
    },

    {
      isolationLevel: "Serializable",
    },
  );

  console.log("TUTORING BOOKING PAYMENT CONFIRMED:", {
    bookingId: booking.id,
    stripeSessionId: session.id,
  });

  return true;
}

/**
 * Ensures that a canonical TutoringSession and its shared Whiteboard
 * exist for an already-finalized tutoring Booking.
 *
 * This helper is intentionally kept for existing callers that may need
 * to repair or initialize canonical session records outside the payment
 * finalization flow.
 *
 * It does NOT create a Daily room.
 */
export async function ensureCanonicalTutoringSession(
  bookingOrId:
    | {
        id: string;
        studentId?: string;
        educatorId?: string;
        serviceId?: string | null;
        startTime?: Date;
        endTime?: Date;
        availability?: { startTime: Date; endTime: Date } | null;
      }
    | string,
) {
  const booking =
    typeof bookingOrId === "string"
      ? await prisma.booking.findUnique({
          where: {
            id: bookingOrId,
          },

          select: {
            id: true,
            studentId: true,
            educatorId: true,
            serviceId: true,
            startTime: true,
            endTime: true,
            availability: {
              select: {
                startTime: true,
                endTime: true,
              },
            },
          },
        })
      : await prisma.booking.findUnique({
          where: {
            id: bookingOrId.id,
          },

          select: {
            id: true,
            studentId: true,
            educatorId: true,
            serviceId: true,
            startTime: true,
            endTime: true,
            availability: {
              select: {
                startTime: true,
                endTime: true,
              },
            },
          },
        });

  if (!booking) {
    throw new Error(
      "Unable to initialize canonical tutoring session: booking not found.",
    );
  }

  // Booking.startTime/endTime are authoritative.
  //
  // For Find Tutor bookings, these contain the learner-selected
  // interval inside the larger educator availability window.
  const startTime = booking.startTime;
  const endTime = booking.endTime;

  /*
   * IMPORTANT:
   *
   * Do not create a Daily video room here.
   *
   * Payment finalization should only establish the canonical database
   * records. Daily room creation happens lazily when the learner or
   * tutor actually joins the tutoring session.
   *
   * This prevents future or abandoned bookings from consuming video
   * resources and prevents a temporary Daily API problem from turning
   * into a payment-finalization failure.
   */

  await prisma.$transaction(
    async (tx) => {
      await tx.tutoringSession.upsert({
        where: {
          bookingId: booking.id,
        },

        create: {
          bookingId: booking.id,
          learnerId: booking.studentId,
          educatorId: booking.educatorId,
          serviceId: booking.serviceId,
          scheduledStart: startTime,
          scheduledEnd: endTime,
          status: "SCHEDULED",
        },

        update: {
          learnerId: booking.studentId,
          educatorId: booking.educatorId,
          serviceId: booking.serviceId,
          scheduledStart: startTime,
          scheduledEnd: endTime,
        },
      });

      await tx.whiteboard.upsert({
        where: {
          bookingId: booking.id,
        },

        create: {
          userId: booking.studentId,
          bookingId: booking.id,
          isStandalone: false,
          name: "Session Whiteboard",

          data: {
            version: 1,
            pages: [],
            currentPageIndex: 0,
          },
        },

        update: {},
      });
    },

    {
      isolationLevel: "Serializable",
    },
  );
}
