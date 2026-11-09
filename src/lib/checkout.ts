/**
 * E-Commerce Checkout Utilities & State Management
 */

export interface CartItem {
  id: string;
  name: string;
  description: string;
  price: number;
  quantity: number;
  image?: string;
  sku: string;
}

export interface ShippingAddress {
  fullName: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  phone?: string;
}

export interface BillingAddress {
  fullName: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

export type PaymentMethodType = "credit_card" | "express_wallet" | "paypal";

export interface PaymentDetails {
  method: PaymentMethodType;
  cardNumber?: string;
  cardholderName?: string;
  expiryDate?: string;
  cvv?: string;
  paypalEmail?: string;
}

export interface ShippingMethod {
  id: string;
  name: string;
  deliveryEstimate: string;
  price: number;
}

export const SHIPPING_METHODS: ShippingMethod[] = [
  {
    id: "standard",
    name: "Standard Ground Delivery",
    deliveryEstimate: "3-5 Business Days",
    price: 0,
  },
  {
    id: "express",
    name: "Expedited Air Shipping",
    deliveryEstimate: "1-2 Business Days",
    price: 15.0,
  },
  {
    id: "priority",
    name: "Overnight Priority Courier",
    deliveryEstimate: "Next Morning Delivery",
    price: 29.0,
  },
];

export const DEFAULT_CART_ITEMS: CartItem[] = [
  {
    id: "lumina-hw-key",
    name: "Lumina FIDO2 Biometric Security Key",
    description: "Enterprise NFC & USB-C Hardware Authenticator for zero-trust trading sessions",
    price: 65.0,
    quantity: 1,
    sku: "LUM-SEC-KEY-V2",
  },
  {
    id: "lumina-pro-sub",
    name: "Lumina Pro Terminal (1-Year License)",
    description: "Real-time Level 2 order book, algorithmic forecast models & instant alerts",
    price: 120.0,
    quantity: 1,
    sku: "LUM-SUB-PRO-12M",
  },
];

export const ACCEPTED_PAYMENT_METHODS = [
  { id: "visa", name: "Visa", icon: "visa" },
  { id: "mastercard", name: "Mastercard", icon: "mastercard" },
  { id: "amex", name: "American Express", icon: "amex" },
  { id: "discover", name: "Discover", icon: "discover" },
  { id: "apple_pay", name: "Apple Pay", icon: "apple_pay" },
  { id: "google_pay", name: "Google Pay", icon: "google_pay" },
  { id: "paypal", name: "PayPal", icon: "paypal" },
];

/**
 * Validates a payment card number using the Luhn Algorithm (Mod 10 Checksum).
 */
export function validateLuhn(cardNumber: string): boolean {
  const digits = cardNumber.replace(/\D/g, "");
  if (digits.length < 13 || digits.length > 19) {
    return false;
  }

  let sum = 0;
  let shouldDouble = false;

  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = parseInt(digits.charAt(i), 10);

    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }

    sum += digit;
    shouldDouble = !shouldDouble;
  }

  return sum % 10 === 0;
}

/**
 * Detects card brand from card number prefix (IIN / BIN).
 */
export function detectCardBrand(
  cardNumber: string,
): "visa" | "mastercard" | "amex" | "discover" | "unknown" {
  const clean = cardNumber.replace(/\D/g, "");
  if (/^4/.test(clean)) return "visa";
  if (/^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/.test(clean)) return "mastercard";
  if (/^3[47]/.test(clean)) return "amex";
  if (/^(6011|65|64[4-9]|622)/.test(clean)) return "discover";
  return "unknown";
}

/**
 * Auto-formats card number string with standard space separation.
 * Formats Amex as 4-6-5 and other cards as 4-4-4-4.
 */
export function formatCardNumber(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 19);
  const brand = detectCardBrand(digits);

  if (brand === "amex") {
    // 4 - 6 - 5 format for American Express
    const part1 = digits.slice(0, 4);
    const part2 = digits.slice(4, 10);
    const part3 = digits.slice(10, 15);
    return [part1, part2, part3].filter(Boolean).join(" ");
  }

  // Standard 4 - 4 - 4 - 4 format
  const parts: string[] = [];
  for (let i = 0; i < digits.length; i += 4) {
    parts.push(digits.slice(i, i + 4));
  }
  return parts.join(" ");
}

/**
 * Auto-formats MM / YY expiration dates.
 */
export function formatExpiryDate(value: string): string {
  const digits = value.replace(/\D/g, "").slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)} / ${digits.slice(2, 4)}`;
}

/**
 * Calculates order totals including subtotal, tax, shipping, and discount.
 */
export function calculateOrderTotals(params: {
  items: CartItem[];
  shippingFee: number;
  discountPercentage?: number;
  taxRate?: number;
}): {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  shippingFee: number;
  total: number;
} {
  const subtotal = params.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discountRate = params.discountPercentage ?? 0;
  const discountAmount = Number(((subtotal * discountRate) / 100).toFixed(2));
  const taxableBase = Math.max(0, subtotal - discountAmount);
  const taxRate = params.taxRate ?? 0.0825; // 8.25% standard tax
  const taxAmount = Number((taxableBase * taxRate).toFixed(2));
  const shippingFee = params.shippingFee;
  const total = Number((taxableBase + taxAmount + shippingFee).toFixed(2));

  return {
    subtotal,
    discountAmount,
    taxAmount,
    shippingFee,
    total,
  };
}
