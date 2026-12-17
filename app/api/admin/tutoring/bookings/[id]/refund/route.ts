
import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { stripe } from "@/lib/stripe";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: RouteContext) {
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  if (session.user.role !== "Admin") {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 },
    );
  }

  const { id } = await params;

  try {
    const booking = await prisma.booking.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        paymentAmount: true,
        paymentCurrency: true,
        paymentIntentId: true,
        stripeSessionId: true,
        studentId: true,
      },
    });

    if (!booking) {
      return NextResponse.json(
        { error: "Booking not found." },
        { status: 404 },
      );
    }

    if (booking.status !== "Cancelled") {
      return NextResponse.json(
        { error: "Only cancelled tutoring bookings can be refunded." },
        { status: 409 },
      );
    }

    if (!booking.paymentIntentId) {
      return NextResponse.json(
        {
          error: "This booking has no confirmed Stripe payment to refund.",
        },
        { status: 409 },
      );
    }

    if (
      booking.paymentAmount == null ||
      !Number.isInteger(booking.paymentAmount) ||
      booking.paymentAmount <= 0
    ) {
      return NextResponse.json(
        { error: "Booking has no valid payment amount snapshot." },
        { status: 409 },
      );
    }

    const currency = booking.paymentCurrency?.trim().toLowerCase();

    if (!currency || !/^[a-z]{3}$/.test(currency)) {
      return NextResponse.json(
        { error: "Booking has no valid payment currency snapshot." },
        { status: 409 },
      );
    }

        // Verify that the booking snapshot matches the original Stripe payment.
    const paymentIntent = await stripe.paymentIntents.retrieve(
      booking.paymentIntentId,
    );

    if (paymentIntent.status !== "succeeded") {
      return NextResponse.json(
        { error: "The original Stripe payment is not confirmed as successful." },
        { status: 409 },
      );
    }

    if (
      paymentIntent.amount_received !== booking.paymentAmount ||
      paymentIntent.currency.toLowerCase() !== currency
    ) {
      console.error("Tutoring refund payment snapshot mismatch:", {
        bookingId: booking.id,
        bookingAmount: booking.paymentAmount,
        stripeAmountReceived: paymentIntent.amount_received,
        bookingCurrency: currency,
        stripeCurrency: paymentIntent.currency,
      });

      return NextResponse.json(
        {
          error:
            "Booking payment snapshot does not match the original Stripe payment. Manual reconciliation is required.",
        },
        { status: 409 },
      );
    }

    // Retrieve all refunds because Stripe may paginate beyond 100.
    // Only successful refunds count against the refundable balance.
    let alreadyRefunded = 0;
    let startingAfter: string | undefined;

    do {
      const page = await stripe.refunds.list({
        payment_intent: booking.paymentIntentId,
        limit: 100,
        ...(startingAfter ? { starting_after: startingAfter } : {}),
      });

      for (const refund of page.data) {
        if (refund.status !== "succeeded") {
          continue;
        }

        if (refund.currency.toLowerCase() !== currency) {
          return NextResponse.json(
            {
              error:
                "Existing successful refund currency does not match the booking payment currency.",
            },
            { status: 409 },
          );
        }

        alreadyRefunded += refund.amount;
      }

      startingAfter = page.has_more
        ? page.data[page.data.length - 1]?.id
        : undefined;

      if (page.has_more && !startingAfter) {
        throw new Error(
          "Stripe refund pagination returned has_more without a final refund ID.",
        );
      }
    } while (startingAfter);

    const remainingRefund = booking.paymentAmount - alreadyRefunded;

    if (remainingRefund <= 0) {
      return NextResponse.json({
        success: true,
        alreadyRefunded: true,
        amount: alreadyRefunded,
        currency,
      });
    }

    const refund = await stripe.refunds.create(
      {
        payment_intent: booking.paymentIntentId,
        amount: remainingRefund,
        metadata: {
          bookingId: booking.id,
          reason: "tutoring_booking_cancellation",
          processedBy: session.user.id,
        },
      },
      {
        // Amount-specific key avoids Stripe reusing an earlier
        // idempotent response if a later partial refund is required.
        idempotencyKey:
          `justdy-tutoring-refund-${booking.id}-${remainingRefund}`,
      },
    );

    return NextResponse.json({
      success: true,
      refundId: refund.id,
      amount: refund.amount,
      currency: refund.currency,
      status: refund.status,
    });
  } catch (error) {
    console.error("Admin tutoring refund error:", error);

    return NextResponse.json(
      { error: "Unable to process this tutoring refund." },
      { status: 502 },
    );
  }
}
