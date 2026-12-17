
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  findUnique: vi.fn(),
  refundList: vi.fn(),
  refundCreate: vi.fn(),
}));

vi.mock("next/headers", () => ({
  headers: vi.fn(async () => new Headers()),
}));

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: mocks.getSession,
    },
  },
}));

vi.mock("@/lib/prisma", () => ({
  default: {
    booking: {
      findUnique: mocks.findUnique,
    },
  },
}));

vi.mock("@/lib/stripe", () => ({
  stripe: {
    refunds: {
      list: mocks.refundList,
      create: mocks.refundCreate,
    },
  },
}));

// Adjust this import if your actual route is located elsewhere.
import { POST } from "@/app/api/admin/tutoring/bookings/[id]/refund/route";

const context = {
  params: Promise.resolve({ id: "booking_1" }),
};

function makeRequest() {
  return new Request(
    "http://localhost/api/admin/tutoring/bookings/booking_1/refund",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason: "Admin refund" }),
    },
  );
}

function makeBooking(overrides = {}) {
  return {
    id: "booking_1",
    status: "Cancelled",
    paymentIntentId: "pi_test_123",
    paymentAmount: 12000,
    paymentCurrency: "usd",
    ...overrides,
  };
}

function makeSession(role = "Admin") {
  return {
    user: {
      id: "admin_1",
      role,
    },
  };
}

function makeRefund(
  id: string,
  amount: number,
  status: string,
  currency = "usd",
) {
  return {
    id,
    amount,
    status,
    currency,
  };
}


type RefundMock = {
  id: string;
  amount: number;
  status: string;
  currency: string;
};

function makeRefundPage(
  data: RefundMock[] = [],
  has_more: boolean = false,
) {
  return {
    data,
    has_more,
  };
}


async function callRoute() {
  return POST(makeRequest() as never, context as never);
}

async function responseJson(response: Response) {
  return response.json();
}

describe("Admin tutoring refund route", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.getSession.mockResolvedValue(makeSession());
    mocks.findUnique.mockResolvedValue(makeBooking());

    mocks.refundList.mockResolvedValue(
      makeRefundPage([], false),
    );

    mocks.refundCreate.mockResolvedValue({
      id: "re_test_123",
      amount: 12000,
      currency: "usd",
      status: "succeeded",
    });
  });

  it("rejects unauthenticated requests", async () => {
    mocks.getSession.mockResolvedValue(null);

    const response = await callRoute();

    expect(response.status).toBe(401);
    expect(mocks.refundCreate).not.toHaveBeenCalled();
  });

  it("rejects non-admin users", async () => {
    mocks.getSession.mockResolvedValue(makeSession("User"));

    const response = await callRoute();

    expect(response.status).toBe(403);
    expect(mocks.refundCreate).not.toHaveBeenCalled();
  });

  it("returns 404 when the booking does not exist", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const response = await callRoute();

    expect(response.status).toBe(404);
  });

  it("rejects bookings that are not cancelled", async () => {
    mocks.findUnique.mockResolvedValue(
      makeBooking({ status: "Confirmed" }),
    );

    const response = await callRoute();

    expect(response.status).toBe(409);
    expect(mocks.refundCreate).not.toHaveBeenCalled();
  });

  it("rejects bookings without a payment intent", async () => {
    mocks.findUnique.mockResolvedValue(
      makeBooking({ paymentIntentId: null }),
    );

    const response = await callRoute();

    expect(response.status).toBe(409);
    expect(mocks.refundCreate).not.toHaveBeenCalled();
  });

  it("rejects invalid payment amount snapshots", async () => {
    mocks.findUnique.mockResolvedValue(
      makeBooking({ paymentAmount: -100 }),
    );

    const response = await callRoute();

    expect(response.status).toBe(409);
    expect(mocks.refundCreate).not.toHaveBeenCalled();
  });

  it("rejects missing payment currency", async () => {
    mocks.findUnique.mockResolvedValue(
      makeBooking({ paymentCurrency: null }),
    );

    const response = await callRoute();

    expect(response.status).toBe(409);
    expect(mocks.refundCreate).not.toHaveBeenCalled();
  });

  it("refunds only the remaining amount after successful refunds", async () => {
    mocks.refundList.mockResolvedValue(
      makeRefundPage(
        [
          makeRefund("re_success", 4000, "succeeded"),
          makeRefund("re_pending", 3000, "pending"),
          makeRefund("re_failed", 1000, "failed"),
        ],
        false,
      ),
    );

    mocks.refundCreate.mockResolvedValue({
      id: "re_remaining",
      amount: 8000,
      currency: "usd",
      status: "succeeded",
    });

    const response = await callRoute();
    const body = await responseJson(response);

    expect(response.status).toBe(200);

    expect(mocks.refundCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        payment_intent: "pi_test_123",
        amount: 8000,
        metadata: expect.objectContaining({
          bookingId: "booking_1",
        }),
      }),
      expect.objectContaining({
        idempotencyKey:
          "justdy-tutoring-refund-booking_1-8000",
      }),
    );

    expect(body.amount).toBe(8000);
    expect(body.currency).toBe("usd");
  });

  it("does not create a refund when the full amount was already refunded", async () => {
    mocks.refundList.mockResolvedValue(
      makeRefundPage(
        [
          makeRefund("re_1", 7000, "succeeded"),
          makeRefund("re_2", 5000, "succeeded"),
        ],
        false,
      ),
    );

    const response = await callRoute();
    const body = await responseJson(response);

    expect(response.status).toBe(200);
    expect(body.alreadyRefunded).toBe(true);
    expect(mocks.refundCreate).not.toHaveBeenCalled();
  });

  it("fetches additional refund pages", async () => {
    mocks.refundList
      .mockResolvedValueOnce(
        makeRefundPage(
          [makeRefund("re_page_1", 2000, "succeeded")],
          true,
        ),
      )
      .mockResolvedValueOnce(
        makeRefundPage(
          [makeRefund("re_page_2", 1000, "succeeded")],
          false,
        ),
      );

    const response = await callRoute();

    expect(response.status).toBe(200);
    expect(mocks.refundList).toHaveBeenCalledTimes(2);

    expect(mocks.refundList).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        starting_after: "re_page_1",
      }),
    );

    expect(mocks.refundCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        amount: 9000,
      }),
      expect.anything(),
    );
  });

  it("rejects successful refunds in a different currency", async () => {
    mocks.refundList.mockResolvedValue(
      makeRefundPage(
        [makeRefund("re_wrong_currency", 1000, "succeeded", "eur")],
        false,
      ),
    );

    const response = await callRoute();

    expect(response.status).toBe(409);
    expect(mocks.refundCreate).not.toHaveBeenCalled();
  });

  it("returns an error when Stripe refund creation fails", async () => {
    mocks.refundCreate.mockRejectedValue(
      new Error("Stripe refund failure"),
    );

    const response = await callRoute();

    expect(response.status).toBe(502);
  });

  it("returns the Stripe refund details on success", async () => {
    const response = await callRoute();
    const body = await responseJson(response);

    expect(response.status).toBe(200);
    expect(body.refundId).toBe("re_test_123");
    expect(body.amount).toBe(12000);
    expect(body.currency).toBe("usd");
    expect(body.status).toBe("succeeded");
  });
});
