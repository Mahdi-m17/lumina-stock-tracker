import { NextRequest, NextResponse } from "next/server";
import { clientIp, jsonError, tooMany } from "@/lib/api";
import { recordAuditLog } from "@/lib/audit-logger";
import { validateLuhn, type CartItem, type ShippingAddress } from "@/lib/checkout";

export async function POST(request: NextRequest) {
  const ip = clientIp(request);
  const limited = tooMany(request, "checkout-order", 10);
  if (limited) return limited;

  let body: {
    items?: CartItem[];
    shipping?: ShippingAddress;
    billing?: ShippingAddress;
    payment?: {
      method?: string;
      cardNumber?: string;
      last4?: string;
      brand?: string;
    };
    shippingMethod?: {
      id?: string;
      name?: string;
      price?: number;
    };
    totals?: {
      subtotal?: number;
      total?: number;
    };
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON request body.", 400);
  }

  const { items, shipping, payment, totals } = body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    return jsonError("Cart is empty.", 400);
  }

  if (!shipping || !shipping.fullName?.trim() || !shipping.addressLine1?.trim() || !shipping.postalCode?.trim()) {
    return jsonError("Incomplete shipping address information.", 400);
  }

  // If card payment is provided with full number, perform Luhn checksum validation
  if (payment?.method === "credit_card" && payment.cardNumber) {
    const valid = validateLuhn(payment.cardNumber);
    if (!valid) {
      return jsonError("Invalid card number. Luhn validation check failed.", 400);
    }
  }

  const orderId = `ORD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  void recordAuditLog({
    level: "info",
    category: "auth",
    event: "CHECKOUT_ORDER_PLACED",
    ip,
    endpoint: "/api/checkout/order",
    status: "success",
    details: {
      orderId,
      total: totals?.total,
      itemCount: items.length,
      shippingRecipient: shipping.fullName,
      paymentMethod: payment?.method,
    },
  });

  return NextResponse.json(
    {
      ok: true,
      orderId,
      total: totals?.total,
      message: "Order placed successfully.",
    },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
