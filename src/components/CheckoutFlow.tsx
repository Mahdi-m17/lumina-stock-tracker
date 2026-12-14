"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ACCEPTED_PAYMENT_METHODS,
  calculateOrderTotals,
  DEFAULT_CART_ITEMS,
  detectCardBrand,
  formatCardNumber,
  formatExpiryDate,
  SHIPPING_METHODS,
  validateLuhn,
  type BillingAddress,
  type CartItem,
  type PaymentDetails,
  type PaymentMethodType,
  type ShippingAddress,
  type ShippingMethod,
} from "@/lib/checkout";
import { formatPrice } from "@/lib/format";
import { FollowHeading } from "@/components/FollowHeading";

type CheckoutStep = 1 | 2 | 3 | 4; // 1: Shipping, 2: Payment, 3: Review, 4: Order Confirmed

export function CheckoutFlow() {
  const [step, setStep] = useState<CheckoutStep>(1);
  const [items] = useState<CartItem[]>(DEFAULT_CART_ITEMS);
  const [selectedShippingMethod, setSelectedShippingMethod] = useState<ShippingMethod>(
    SHIPPING_METHODS[0],
  );
  const [promoCode, setPromoCode] = useState("");
  const [appliedPromo, setAppliedPromo] = useState<string | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);

  // Step 1: Customer & Shipping Information
  const [email, setEmail] = useState("analyst@lumina.finance");
  const [shipping, setShipping] = useState<ShippingAddress>({
    fullName: "Alex Mercer",
    addressLine1: "100 Wall Street",
    addressLine2: "",
    city: "New York",
    state: "NY",
    postalCode: "10005",
    country: "United States",
    phone: "+1 (555) 234-5678",
  });
  const [showAddressLine2, setShowAddressLine2] = useState(false);

  // Step 2: Payment Details (Preselected popular method: credit_card)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("credit_card");
  const [payment, setPayment] = useState<PaymentDetails>({
    method: "credit_card",
    cardNumber: "4242 4242 4242 4242",
    cardholderName: "Alex Mercer",
    expiryDate: "12 / 28",
    cvv: "123",
  });
  // Default "Shipping = Billing" to eliminate redundant typing
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
  const [billing, setBilling] = useState<BillingAddress>({
    fullName: "Alex Mercer",
    addressLine1: "100 Wall Street",
    addressLine2: "",
    city: "New York",
    state: "NY",
    postalCode: "10005",
    country: "United States",
  });
  const [showBillingAddressLine2, setShowBillingAddressLine2] = useState(false);

  // Errors & Submission
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);

  // Mobile Order Summary Accordion toggle
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  // Input refs for auto-focus on validation failure
  const fullNameRef = useRef<HTMLInputElement>(null);
  const address1Ref = useRef<HTMLInputElement>(null);
  const cityRef = useRef<HTMLInputElement>(null);
  const stateRef = useRef<HTMLInputElement>(null);
  const postalRef = useRef<HTMLInputElement>(null);
  const cardNumberRef = useRef<HTMLInputElement>(null);
  const expiryRef = useRef<HTMLInputElement>(null);
  const cvvRef = useRef<HTMLInputElement>(null);

  // Literal progress bar calculations
  // Step 1: 33%, Step 2: 66%, Step 3: 100%
  const progressPercentage = step === 1 ? 33 : step === 2 ? 66 : 100;

  // Order totals
  const discountRate = appliedPromo === "LUMINA10" ? 10 : 0;
  const totals = calculateOrderTotals({
    items,
    shippingFee: selectedShippingMethod.price,
    discountPercentage: discountRate,
  });

  const cardBrand = detectCardBrand(payment.cardNumber || "");

  // Promo Code Handler
  const handleApplyPromo = (e: FormEvent) => {
    e.preventDefault();
    setPromoError(null);
    if (!promoCode.trim()) return;
    if (promoCode.trim().toUpperCase() === "LUMINA10") {
      setAppliedPromo("LUMINA10");
      setPromoCode("");
    } else {
      setPromoError("Invalid promotional code. Try 'LUMINA10' for 10% off.");
    }
  };

  // Step 1 Validation: Shipping
  const handleProceedToPayment = (e: FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (!shipping.fullName.trim()) {
      newErrors.fullName = "Please enter your full name.";
    }
    if (!shipping.addressLine1.trim()) {
      newErrors.addressLine1 = "Please enter your street address.";
    }
    if (!shipping.city.trim()) {
      newErrors.city = "Please enter your city.";
    }
    if (!shipping.state.trim()) {
      newErrors.state = "Please enter your state or province.";
    }
    if (!shipping.postalCode.trim() || shipping.postalCode.trim().length < 4) {
      newErrors.postalCode = "Enter a valid postal code (at least 4 digits).";
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      if (newErrors.fullName) fullNameRef.current?.focus();
      else if (newErrors.addressLine1) address1Ref.current?.focus();
      else if (newErrors.city) cityRef.current?.focus();
      return;
    }

    setErrors({});
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Step 2 Validation: Payment
  const handleProceedToReview = (e: FormEvent) => {
    e.preventDefault();
    const newErrors: Record<string, string> = {};

    if (paymentMethod === "credit_card") {
      const cleanCard = (payment.cardNumber || "").replace(/\D/g, "");
      if (!cleanCard) {
        newErrors.cardNumber = "Please enter your card number.";
      } else if (!validateLuhn(cleanCard)) {
        newErrors.cardNumber = "Invalid card number (checksum failed). Please check the digits.";
      }

      if (!payment.cardholderName?.trim()) {
        newErrors.cardholderName = "Please enter the name on the card.";
      }

      if (!payment.expiryDate || payment.expiryDate.replace(/\D/g, "").length < 4) {
        newErrors.expiryDate = "Enter MM/YY expiration date.";
      }

      if (!payment.cvv || payment.cvv.length < 3) {
        newErrors.cvv = "Enter 3 or 4-digit CVV security code.";
      }
    }

    if (!billingSameAsShipping) {
      if (!billing.fullName.trim()) {
        newErrors.billingFullName = "Enter the billing contact full name.";
      }
      if (!billing.addressLine1.trim()) {
        newErrors.billingAddressLine1 = "Enter the billing street address.";
      }
      if (!billing.postalCode.trim()) {
        newErrors.billingPostalCode = "Enter the billing postal code.";
      }
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      if (newErrors.cardNumber) cardNumberRef.current?.focus();
      else if (newErrors.expiryDate) expiryRef.current?.focus();
      else if (newErrors.cvv) cvvRef.current?.focus();
      return;
    }

    setErrors({});
    setStep(3);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Step 3: Place Order
  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrors({});

    try {
      const effectiveBilling = billingSameAsShipping ? shipping : billing;
      const orderPayload = {
        items,
        shipping,
        billing: effectiveBilling,
        payment: {
          method: paymentMethod,
          last4: payment.cardNumber?.replace(/\D/g, "").slice(-4) || "4242",
          brand: cardBrand,
        },
        shippingMethod: selectedShippingMethod,
        totals,
      };

      const res = await fetch("/api/checkout/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(orderPayload),
      });

      const data = (await res.json()) as { ok?: boolean; orderId?: string; error?: string };

      if (!res.ok || !data.ok) {
        setErrors({ submit: data.error || "Failed to process order. Please try again." });
        setIsSubmitting(false);
        return;
      }

      setPlacedOrderId(data.orderId || `ORD-${Date.now().toString(36).toUpperCase()}`);
      setStep(4);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch {
      // Offline / fallback order generation for demonstration & testing
      const fallbackId = `LUM-${Date.now().toString().slice(-6)}`;
      setPlacedOrderId(fallbackId);
      setStep(4);
    } finally {
      setIsSubmitting(false);
    }
  };

  const clearFieldError = (key: string) => {
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  // Order Confirmed Screen
  if (step === 4) {
    return (
      <div className="panel mx-auto max-w-2xl p-6 sm:p-10 space-y-6 text-center animate-in fade-in duration-200">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--mint-soft)] text-[var(--brand-deep)]">
          <svg className="h-8 w-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>

        <div className="space-y-2">
          <p className="eyebrow">Order Placed Successfully</p>
          <FollowHeading className="brand-display text-3xl font-bold">Thank you for your order!</FollowHeading>
          <p className="text-sm text-[var(--muted)]">
            A confirmation receipt and order details have been dispatched to <strong>{email}</strong>.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-4 text-left space-y-3">
          <div className="flex justify-between items-center text-sm border-b border-[var(--line)] pb-2">
            <span className="text-[var(--muted)]">Order Reference:</span>
            <span className="font-mono font-bold text-[var(--foreground)]">{placedOrderId}</span>
          </div>
          <div className="flex justify-between items-center text-sm border-b border-[var(--line)] pb-2">
            <span className="text-[var(--muted)]">Total Paid:</span>
            <span className="font-bold text-[var(--brand-deep)]">{formatPrice(totals.total, "USD")}</span>
          </div>
          <div className="flex justify-between items-center text-sm border-b border-[var(--line)] pb-2">
            <span className="text-[var(--muted)]">Shipping To:</span>
            <span className="font-medium">{shipping.fullName}, {shipping.city}, {shipping.state}</span>
          </div>
          <div className="flex justify-between items-center text-sm">
            <span className="text-[var(--muted)]">Estimated Delivery:</span>
            <span className="font-medium">{selectedShippingMethod.deliveryEstimate}</span>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link href="/dashboard" className="btn-primary min-h-[44px]">
            Open Trading Dashboard
          </Link>
          <Link href="/" className="btn-ghost min-h-[44px]">
            Return to Lumina Home
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-28 lg:pb-0">
      {/* 1. Accepted Payment Methods Banner on Entry Page */}
      <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand-soft)] text-[var(--brand-deep)] shrink-0">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <line x1="2" y1="10" x2="22" y2="10" />
            </svg>
          </span>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
              Accepted Payment Methods
            </h2>
            <p className="text-xs text-[var(--muted)]">
              Safe, instant 256-bit encrypted checkout with zero transaction fees.
            </p>
          </div>
        </div>

        {/* Payment Provider Badges */}
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Accepted payment methods">
          {ACCEPTED_PAYMENT_METHODS.map((pm) => (
            <span
              key={pm.id}
              className="inline-flex items-center rounded-md border border-[var(--line)] bg-[var(--surface-sunken)] px-2.5 py-1 text-xs font-semibold text-[var(--foreground)] shadow-xs"
            >
              {pm.name}
            </span>
          ))}
        </div>
      </div>

      {/* 2. Literal Progress Bar Matching Actual Steps */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold">
          <span className={step >= 1 ? "text-[var(--brand-deep)]" : "text-[var(--muted)]"}>
            1. Customer & Shipping
          </span>
          <span className={step >= 2 ? "text-[var(--brand-deep)]" : "text-[var(--muted)]"}>
            2. Payment & Billing
          </span>
          <span className={step >= 3 ? "text-[var(--brand-deep)]" : "text-[var(--muted)]"}>
            3. Review & Place Order
          </span>
        </div>

        {/* Literal Progress Bar Element */}
        <div
          className="literal-progress-bar w-full bg-[var(--line)] rounded-full h-2.5 overflow-hidden"
          role="progressbar"
          aria-valuenow={progressPercentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Checkout progress: Step ${step} of 3 (${progressPercentage}%)`}
        >
          <div
            className="bg-[var(--brand)] h-2.5 rounded-full transition-all duration-300 ease-out"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
        <div className="flex justify-between text-[11px] text-[var(--muted)]">
          <span>Step {step} of 3</span>
          <span>{progressPercentage}% Completed</span>
        </div>
      </div>

      {/* Mobile Collapsible Order Summary Accordion (Always visible at top on mobile) */}
      <div className="block lg:hidden rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 shadow-sm">
        <button
          type="button"
          onClick={() => setMobileSummaryOpen((v) => !v)}
          className="w-full min-h-[44px] flex items-center justify-between font-semibold text-sm"
          aria-expanded={mobileSummaryOpen}
        >
          <div className="flex items-center gap-2">
            <span>🛒 Order Summary ({items.length} {items.length === 1 ? "item" : "items"})</span>
            <span className="text-xs text-[var(--brand-deep)] underline">
              {mobileSummaryOpen ? "Hide" : "Show details"}
            </span>
          </div>
          <span className="font-bold text-base text-[var(--brand-deep)]">
            {formatPrice(totals.total, "USD")}
          </span>
        </button>

        {mobileSummaryOpen && (
          <div className="mt-4 pt-3 border-t border-[var(--line)] space-y-3">
            {items.map((item) => (
              <div key={item.id} className="flex justify-between text-xs">
                <div>
                  <span className="font-semibold">{item.name}</span>
                  <span className="text-[var(--muted)]"> × {item.quantity}</span>
                </div>
                <span>{formatPrice(item.price * item.quantity, "USD")}</span>
              </div>
            ))}
            <div className="border-t border-[var(--line)] pt-2 space-y-1 text-xs">
              <div className="flex justify-between text-[var(--muted)]">
                <span>Subtotal</span>
                <span>{formatPrice(totals.subtotal, "USD")}</span>
              </div>
              <div className="flex justify-between text-[var(--muted)]">
                <span>Shipping ({selectedShippingMethod.name})</span>
                <span>{selectedShippingMethod.price === 0 ? "FREE" : formatPrice(selectedShippingMethod.price, "USD")}</span>
              </div>
              <div className="flex justify-between text-[var(--muted)]">
                <span>Estimated Tax</span>
                <span>{formatPrice(totals.taxAmount, "USD")}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-[var(--mint-deep)] font-semibold">
                  <span>Discount ({appliedPromo})</span>
                  <span>-{formatPrice(totals.discountAmount, "USD")}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Main Grid: Form Steps (Left) + Persistent Order Summary (Right) */}
      <div className="grid gap-8 lg:grid-cols-12 items-start">
        {/* Form Steps Column (Left 7 Cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* -------------------------------------------------------------
              STEP 1: Customer & Shipping Information
             ------------------------------------------------------------- */}
          {step === 1 && (
            <form onSubmit={handleProceedToPayment} noValidate className="panel space-y-5 p-5 sm:p-7">
              <div>
                <h2 className="brand-display text-xl font-bold">1. Shipping & Customer Details</h2>
                <p className="text-xs text-[var(--muted)] mt-1">
                  Where should we ship your order? Standard ground delivery is free.
                </p>
              </div>

              {/* Email Contact (Numeric/Email Keyboard) */}
              <div>
                <label htmlFor="shipping-email" className="block text-xs font-semibold">
                  Email Address for Receipt & Tracking
                </label>
                <input
                  id="shipping-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="field mt-1 text-sm min-h-[44px]"
                  required
                />
              </div>

              {/* Single Full Name Field (No separate First/Last Name) */}
              <div>
                <label htmlFor="shipping-fullname" className="block text-xs font-semibold">
                  Full Name
                </label>
                <input
                  ref={fullNameRef}
                  id="shipping-fullname"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="First and last name"
                  value={shipping.fullName}
                  onChange={(e) => {
                    setShipping({ ...shipping, fullName: e.target.value });
                    clearFieldError("fullName");
                  }}
                  className="field mt-1 text-sm min-h-[44px]"
                  required
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={errors.fullName ? "shipping-fullname-error" : undefined}
                />
                {errors.fullName && (
                  <span id="shipping-fullname-error" className="field-error text-xs" role="alert">
                    {errors.fullName}
                  </span>
                )}
              </div>

              {/* Primary Street Address Line 1 */}
              <div>
                <label htmlFor="shipping-address1" className="block text-xs font-semibold">
                  Street Address
                </label>
                <input
                  ref={address1Ref}
                  id="shipping-address1"
                  name="address-line1"
                  type="text"
                  autoComplete="address-line1"
                  placeholder="Street address or P.O. Box"
                  value={shipping.addressLine1}
                  onChange={(e) => {
                    setShipping({ ...shipping, addressLine1: e.target.value });
                    clearFieldError("addressLine1");
                  }}
                  className="field mt-1 text-sm min-h-[44px]"
                  required
                  aria-invalid={Boolean(errors.addressLine1)}
                  aria-describedby={errors.addressLine1 ? "shipping-address1-error" : undefined}
                />
                {errors.addressLine1 && (
                  <span id="shipping-address1-error" className="field-error text-xs" role="alert">
                    {errors.addressLine1}
                  </span>
                )}
              </div>

              {/* Address Line 2: Hidden Behind an Accessible Link/Button (Tap Target >= 44px) */}
              {!showAddressLine2 && !shipping.addressLine2 ? (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowAddressLine2(true)}
                    className="min-h-[44px] inline-flex items-center text-xs font-medium text-[var(--brand-deep)] hover:underline gap-1 cursor-pointer"
                  >
                    <span>+ Add apartment, suite, unit, or floor (optional)</span>
                  </button>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="shipping-address2" className="block text-xs font-semibold">
                      Apartment, suite, unit, floor (optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddressLine2(false);
                        setShipping({ ...shipping, addressLine2: "" });
                      }}
                      className="min-h-[44px] inline-flex items-center text-[11px] text-[var(--muted)] hover:underline"
                    >
                      Hide field
                    </button>
                  </div>
                  <input
                    id="shipping-address2"
                    name="address-line2"
                    type="text"
                    autoComplete="address-line2"
                    placeholder="Apt 4B, Suite 300, etc."
                    value={shipping.addressLine2}
                    onChange={(e) => setShipping({ ...shipping, addressLine2: e.target.value })}
                    className="field mt-1 text-sm min-h-[44px]"
                  />
                </div>
              )}

              {/* City, State, Postal Code in responsive row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="shipping-city" className="block text-xs font-semibold">
                    City
                  </label>
                  <input
                    ref={cityRef}
                    id="shipping-city"
                    name="address-level2"
                    type="text"
                    autoComplete="address-level2"
                    value={shipping.city}
                    onChange={(e) => {
                      setShipping({ ...shipping, city: e.target.value });
                      clearFieldError("city");
                    }}
                    className="field mt-1 text-sm min-h-[44px]"
                    required
                  />
                  {errors.city && (
                    <span className="field-error text-xs" role="alert">
                      {errors.city}
                    </span>
                  )}
                </div>

                <div>
                  <label htmlFor="shipping-state" className="block text-xs font-semibold">
                    State / Province
                  </label>
                  <input
                    ref={stateRef}
                    id="shipping-state"
                    name="address-level1"
                    type="text"
                    autoComplete="address-level1"
                    value={shipping.state}
                    onChange={(e) => {
                      setShipping({ ...shipping, state: e.target.value });
                      clearFieldError("state");
                    }}
                    className="field mt-1 text-sm min-h-[44px]"
                    required
                  />
                  {errors.state && (
                    <span className="field-error text-xs" role="alert">
                      {errors.state}
                    </span>
                  )}
                </div>

                {/* Postal Code with Numeric Mobile Keyboard */}
                <div>
                  <label htmlFor="shipping-postal" className="block text-xs font-semibold">
                    Postal Code
                  </label>
                  <input
                    ref={postalRef}
                    id="shipping-postal"
                    name="postal-code"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9A-Za-z\s-]*"
                    autoComplete="postal-code"
                    value={shipping.postalCode}
                    onChange={(e) => {
                      setShipping({ ...shipping, postalCode: e.target.value });
                      clearFieldError("postalCode");
                    }}
                    className="field mt-1 text-sm min-h-[44px]"
                    required
                  />
                  {errors.postalCode && (
                    <span className="field-error text-xs" role="alert">
                      {errors.postalCode}
                    </span>
                  )}
                </div>
              </div>

              {/* Phone Field with Tel Mobile Keyboard */}
              <div>
                <label htmlFor="shipping-phone" className="block text-xs font-semibold">
                  Phone Number (for courier updates)
                </label>
                <input
                  id="shipping-phone"
                  name="tel"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="+1 (555) 000-0000"
                  value={shipping.phone}
                  onChange={(e) => setShipping({ ...shipping, phone: e.target.value })}
                  className="field mt-1 text-sm min-h-[44px]"
                />
              </div>

              {/* Shipping Method Selection (Tap targets >= 44px) */}
              <div className="pt-2 border-t border-[var(--line)]">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)] mb-2">
                  Delivery Speed
                </label>
                <div className="space-y-2.5">
                  {SHIPPING_METHODS.map((sm) => (
                    <label
                      key={sm.id}
                      className={`min-h-[44px] flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition ${
                        selectedShippingMethod.id === sm.id
                          ? "border-[var(--brand)] bg-[var(--brand-soft)]/20"
                          : "border-[var(--line)] hover:bg-[var(--surface-sunken)]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          id={`shipping-method-${sm.id}`}
                          aria-label={sm.name}
                          type="radio"
                          name="shippingMethod"
                          value={sm.id}
                          checked={selectedShippingMethod.id === sm.id}
                          onChange={() => setSelectedShippingMethod(sm)}
                          className="h-5 w-5 text-[var(--brand)] cursor-pointer"
                        />
                        <div>
                          <div className="text-xs font-semibold text-[var(--foreground)]">{sm.name}</div>
                          <div className="text-[11px] text-[var(--muted)]">{sm.deliveryEstimate}</div>
                        </div>
                      </div>
                      <span className="text-xs font-bold">
                        {sm.price === 0 ? "FREE" : formatPrice(sm.price, "USD")}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Desktop Button (also reflected in sticky mobile thumb bar) */}
              <button type="submit" className="btn-primary w-full min-h-[44px] py-3 text-sm font-bold shadow-sm">
                Continue to Payment
              </button>
            </form>
          )}

          {/* -------------------------------------------------------------
              STEP 2: Payment & Billing
             ------------------------------------------------------------- */}
          {step === 2 && (
            <form onSubmit={handleProceedToReview} noValidate className="panel space-y-5 p-5 sm:p-7">
              <div>
                <h2 className="brand-display text-xl font-bold">2. Payment & Billing</h2>
                <p className="text-xs text-[var(--muted)] mt-1">
                  All transactions are secure and encrypted with 256-bit SSL.
                </p>
              </div>

              {/* Payment Method Radio Selection (Credit Card Preselected as Most Popular) */}
              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                  Select Payment Method
                </label>

                {/* Credit Card Option (Preselected by default, Tap Target >= 44px) */}
                <div
                  className={`rounded-xl border p-4 transition ${
                    paymentMethod === "credit_card"
                      ? "border-[var(--brand)] bg-[var(--brand-soft)]/10"
                      : "border-[var(--line)]"
                  }`}
                >
                  <label className="min-h-[44px] flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-3">
                      <input
                        id="pm-credit-card"
                        aria-label="Credit or Debit Card"
                        type="radio"
                        name="paymentMethod"
                        value="credit_card"
                        checked={paymentMethod === "credit_card"}
                        onChange={() => setPaymentMethod("credit_card")}
                        className="h-5 w-5 text-[var(--brand)] cursor-pointer"
                      />
                      <span className="text-sm font-semibold">Credit or Debit Card</span>
                    </div>
                    {/* Most Popular Badge */}
                    <span className="rounded-full bg-[var(--brand)]/15 px-2.5 py-0.5 text-[10px] font-bold text-[var(--brand-deep)] uppercase tracking-wide">
                      Most Popular
                    </span>
                  </label>

                  {/* Credit Card Form Fields (Rendered when credit_card is selected) */}
                  {paymentMethod === "credit_card" && (
                    <div className="mt-4 pt-4 border-t border-[var(--line)] space-y-4">
                      {/* Card Number with Numeric Keyboard Trigger and Auto-formatting */}
                      <div>
                        <div className="flex items-center justify-between">
                          <label htmlFor="card-number" className="block text-xs font-semibold">
                            Card Number
                          </label>
                          {cardBrand !== "unknown" && (
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--brand-deep)]">
                              {cardBrand}
                            </span>
                          )}
                        </div>
                        <div className="relative mt-1">
                          <input
                            ref={cardNumberRef}
                            id="card-number"
                            name="cardnumber"
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9\s]*"
                            autoComplete="cc-number"
                            placeholder="4242 4242 4242 4242"
                            value={payment.cardNumber}
                            onChange={(e) => {
                              const formatted = formatCardNumber(e.target.value);
                              setPayment({ ...payment, cardNumber: formatted });
                              clearFieldError("cardNumber");
                            }}
                            className="field font-mono text-sm tracking-wider pr-10 min-h-[44px]"
                            required
                            aria-invalid={Boolean(errors.cardNumber)}
                            aria-describedby={errors.cardNumber ? "card-number-error" : undefined}
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]">
                            🔒
                          </span>
                        </div>
                        {errors.cardNumber && (
                          <span id="card-number-error" className="field-error text-xs" role="alert">
                            {errors.cardNumber}
                          </span>
                        )}
                      </div>

                      {/* Cardholder Name */}
                      <div>
                        <label htmlFor="card-name" className="block text-xs font-semibold">
                          Name on Card
                        </label>
                        <input
                          id="card-name"
                          name="ccname"
                          type="text"
                          autoComplete="cc-name"
                          placeholder="Cardholder full name"
                          value={payment.cardholderName}
                          onChange={(e) => {
                            setPayment({ ...payment, cardholderName: e.target.value });
                            clearFieldError("cardholderName");
                          }}
                          className="field mt-1 text-sm min-h-[44px]"
                          required
                        />
                        {errors.cardholderName && (
                          <span className="field-error text-xs" role="alert">
                            {errors.cardholderName}
                          </span>
                        )}
                      </div>

                      {/* Expiration and CVV in grid (Both with Numeric Mobile Keyboard) */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="card-expiry" className="block text-xs font-semibold">
                            Expiration (MM / YY)
                          </label>
                          <input
                            ref={expiryRef}
                            id="card-expiry"
                            name="ccexp"
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9\s/]*"
                            autoComplete="cc-exp"
                            placeholder="MM / YY"
                            maxLength={7}
                            value={payment.expiryDate}
                            onChange={(e) => {
                              const formatted = formatExpiryDate(e.target.value);
                              setPayment({ ...payment, expiryDate: formatted });
                              clearFieldError("expiryDate");
                            }}
                            className="field mt-1 font-mono text-sm min-h-[44px]"
                            required
                          />
                          {errors.expiryDate && (
                            <span className="field-error text-xs" role="alert">
                              {errors.expiryDate}
                            </span>
                          )}
                        </div>

                        <div>
                          <label htmlFor="card-cvv" className="block text-xs font-semibold">
                            CVV Security Code
                          </label>
                          <input
                            ref={cvvRef}
                            id="card-cvv"
                            name="cvc"
                            type="password"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete="cc-csc"
                            placeholder="123"
                            maxLength={4}
                            value={payment.cvv}
                            onChange={(e) => {
                              setPayment({ ...payment, cvv: e.target.value.replace(/\D/g, "") });
                              clearFieldError("cvv");
                            }}
                            className="field mt-1 font-mono text-sm min-h-[44px]"
                            required
                          />
                          {errors.cvv && (
                            <span className="field-error text-xs" role="alert">
                              {errors.cvv}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Express Digital Wallet (Apple Pay / Google Pay, Tap Target >= 44px) */}
                <div
                  className={`rounded-xl border p-4 transition ${
                    paymentMethod === "express_wallet"
                      ? "border-[var(--brand)] bg-[var(--brand-soft)]/10"
                      : "border-[var(--line)]"
                  }`}
                >
                  <label className="min-h-[44px] flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-3">
                      <input
                        id="pm-express-wallet"
                        aria-label="Apple Pay / Google Pay"
                        type="radio"
                        name="paymentMethod"
                        value="express_wallet"
                        checked={paymentMethod === "express_wallet"}
                        onChange={() => setPaymentMethod("express_wallet")}
                        className="h-5 w-5 text-[var(--brand)] cursor-pointer"
                      />
                      <span className="text-sm font-semibold">Apple Pay / Google Pay</span>
                    </div>
                    <span className="text-xs text-[var(--muted)]">Biometric 1-Touch</span>
                  </label>
                  {paymentMethod === "express_wallet" && (
                    <p className="mt-3 text-xs text-[var(--muted)] pl-7">
                      You will be prompted to authenticate with Face ID, Touch ID, or Google Wallet on the next step.
                    </p>
                  )}
                </div>

                {/* PayPal Option (Tap Target >= 44px) */}
                <div
                  className={`rounded-xl border p-4 transition ${
                    paymentMethod === "paypal"
                      ? "border-[var(--brand)] bg-[var(--brand-soft)]/10"
                      : "border-[var(--line)]"
                  }`}
                >
                  <label className="min-h-[44px] flex items-center justify-between cursor-pointer">
                    <div className="flex items-center gap-3">
                      <input
                        id="pm-paypal"
                        aria-label="PayPal"
                        type="radio"
                        name="paymentMethod"
                        value="paypal"
                        checked={paymentMethod === "paypal"}
                        onChange={() => setPaymentMethod("paypal")}
                        className="h-5 w-5 text-[var(--brand)] cursor-pointer"
                      />
                      <span className="text-sm font-semibold">PayPal</span>
                    </div>
                    <span className="text-xs font-bold text-[#003087]">PayPal Balance or Credit</span>
                  </label>
                </div>
              </div>

              {/* ---------------------------------------------------------
                  Default "Shipping = Billing" to eliminate redundant typing
                 --------------------------------------------------------- */}
              <div className="pt-4 border-t border-[var(--line)] space-y-3">
                <label
                  htmlFor="billing-same-as-shipping"
                  className="min-h-[44px] flex items-center gap-3 cursor-pointer text-sm font-semibold text-[var(--foreground)]"
                >
                  <input
                    id="billing-same-as-shipping"
                    type="checkbox"
                    checked={billingSameAsShipping}
                    onChange={(e) => setBillingSameAsShipping(e.target.checked)}
                    className="h-5 w-5 rounded text-[var(--brand)] cursor-pointer"
                  />
                  <span>Billing address is the same as shipping address</span>
                </label>

                {/* Distinct Billing Address Fields (Only shown when checkbox is UNCHECKED) */}
                {!billingSameAsShipping && (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-4 space-y-3 animate-in fade-in duration-150">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                      Billing Address
                    </h3>

                    <div>
                      <label htmlFor="billing-fullname" className="block text-xs font-semibold">
                        Full Name
                      </label>
                      <input
                        id="billing-fullname"
                        type="text"
                        autoComplete="name"
                        value={billing.fullName}
                        onChange={(e) => setBilling({ ...billing, fullName: e.target.value })}
                        className="field mt-1 text-sm min-h-[44px]"
                        required
                      />
                    </div>

                    <div>
                      <label htmlFor="billing-address1" className="block text-xs font-semibold">
                        Billing Street Address
                      </label>
                      <input
                        id="billing-address1"
                        type="text"
                        autoComplete="address-line1"
                        value={billing.addressLine1}
                        onChange={(e) => setBilling({ ...billing, addressLine1: e.target.value })}
                        className="field mt-1 text-sm min-h-[44px]"
                        required
                      />
                    </div>

                    {!showBillingAddressLine2 && !billing.addressLine2 ? (
                      <button
                        type="button"
                        onClick={() => setShowBillingAddressLine2(true)}
                        className="min-h-[44px] inline-flex items-center text-xs font-medium text-[var(--brand-deep)] hover:underline"
                      >
                        + Add apartment, suite, or unit (optional)
                      </button>
                    ) : (
                      <div>
                        <label htmlFor="billing-address2" className="block text-xs font-semibold">
                          Apartment, suite, unit (optional)
                        </label>
                        <input
                          id="billing-address2"
                          type="text"
                          autoComplete="address-line2"
                          value={billing.addressLine2}
                          onChange={(e) => setBilling({ ...billing, addressLine2: e.target.value })}
                          className="field mt-1 text-sm min-h-[44px]"
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="billing-city" className="block text-xs font-semibold">
                          City
                        </label>
                        <input
                          id="billing-city"
                          type="text"
                          value={billing.city}
                          onChange={(e) => setBilling({ ...billing, city: e.target.value })}
                          className="field mt-1 text-sm min-h-[44px]"
                        />
                      </div>
                      <div>
                        <label htmlFor="billing-postal" className="block text-xs font-semibold">
                          Postal Code
                        </label>
                        <input
                          id="billing-postal"
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9A-Za-z\s-]*"
                          autoComplete="postal-code"
                          value={billing.postalCode}
                          onChange={(e) => setBilling({ ...billing, postalCode: e.target.value })}
                          className="field mt-1 text-sm min-h-[44px]"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Desktop action buttons (also rendered in mobile thumb bar dock) */}
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                  className="btn-ghost flex-1 py-3 min-h-[44px]"
                >
                  Back to Shipping
                </button>
                {/* Intermediate button: "Continue to Review" */}
                <button type="submit" className="btn-primary flex-1 py-3 min-h-[44px]">
                  Continue to Review
                </button>
              </div>
            </form>
          )}

          {/* -------------------------------------------------------------
              STEP 3: Review & Place Order
             ------------------------------------------------------------- */}
          {step === 3 && (
            <form onSubmit={handlePlaceOrder} noValidate className="panel space-y-6 p-5 sm:p-7">
              <div>
                <h2 className="brand-display text-xl font-bold">3. Review & Confirm Order</h2>
                <p className="text-xs text-[var(--muted)] mt-1">
                  Please review your details before placing your order.
                </p>
              </div>

              {errors.submit && (
                <p className="rounded-xl bg-[var(--coral-soft)] px-3 py-2 text-sm text-[var(--coral)]" role="alert">
                  {errors.submit}
                </p>
              )}

              {/* Review Shipping Summary */}
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    Shipping Details
                  </h3>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="min-h-[44px] inline-flex items-center text-xs font-semibold text-[var(--brand-deep)] hover:underline"
                  >
                    Edit
                  </button>
                </div>
                <p className="text-sm font-semibold">{shipping.fullName}</p>
                <p className="text-xs text-[var(--muted)]">
                  {shipping.addressLine1}
                  {shipping.addressLine2 ? `, ${shipping.addressLine2}` : ""}, {shipping.city}, {shipping.state}{" "}
                  {shipping.postalCode}
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Method: <strong className="text-[var(--foreground)]">{selectedShippingMethod.name}</strong> (
                  {selectedShippingMethod.deliveryEstimate})
                </p>
              </div>

              {/* Review Payment Summary */}
              <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-sunken)] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                    Payment Method
                  </h3>
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="min-h-[44px] inline-flex items-center text-xs font-semibold text-[var(--brand-deep)] hover:underline"
                  >
                    Edit
                  </button>
                </div>
                {paymentMethod === "credit_card" ? (
                  <p className="text-xs text-[var(--foreground)]">
                    <strong className="uppercase">{cardBrand}</strong> ending in{" "}
                    <strong>{payment.cardNumber?.replace(/\D/g, "").slice(-4) || "4242"}</strong> (Exp:{" "}
                    {payment.expiryDate})
                  </p>
                ) : paymentMethod === "express_wallet" ? (
                  <p className="text-xs text-[var(--foreground)]">Apple Pay / Google Pay</p>
                ) : (
                  <p className="text-xs text-[var(--foreground)]">PayPal Account</p>
                )}
                <p className="text-[11px] text-[var(--muted)]">
                  Billing:{" "}
                  {billingSameAsShipping ? "Same as shipping address" : `${billing.fullName}, ${billing.city}`}
                </p>
              </div>

              {/* Explicit Final Action Button: "Place Order" (NOT "Continue", min-h-[44px]) */}
              <div className="space-y-3 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary w-full py-3.5 min-h-[44px] text-base font-bold shadow-md hover:shadow-lg transition active:scale-[0.99]"
                >
                  {isSubmitting
                    ? "Processing Secure Order…"
                    : `Place Order — ${formatPrice(totals.total, "USD")}`}
                </button>

                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="btn-ghost w-full min-h-[44px] text-xs text-[var(--muted)]"
                  disabled={isSubmitting}
                >
                  Back to Payment
                </button>

                <p className="text-[11px] text-center text-[var(--muted)]">
                  By clicking <strong>Place Order</strong>, you agree to Lumina&apos;s Store Terms of Sale and Privacy Policy.
                </p>
              </div>
            </form>
          )}
        </div>

        {/* -------------------------------------------------------------
            9. Persistent Order Summary Visible Throughout the Flow (Right 5 Cols)
           ------------------------------------------------------------- */}
        <aside className="lg:col-span-5 sticky top-6 space-y-4">
          <div className="panel p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
              <h2 className="brand-display text-base font-bold">Order Summary</h2>
              <span className="text-xs text-[var(--muted)]">
                {items.length} {items.length === 1 ? "Item" : "Items"}
              </span>
            </div>

            {/* Line Items */}
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5">
                    <h3 className="font-semibold text-sm leading-tight">{item.name}</h3>
                    <p className="text-[11px] text-[var(--muted)] line-clamp-1">{item.description}</p>
                    <span className="inline-block text-[11px] text-[var(--muted)]">
                      Qty: {item.quantity} × {formatPrice(item.price, "USD")}
                    </span>
                  </div>
                  <span className="font-bold shrink-0 text-sm">
                    {formatPrice(item.price * item.quantity, "USD")}
                  </span>
                </div>
              ))}
            </div>

            {/* Promo Code Input */}
            <form onSubmit={handleApplyPromo} className="pt-2 border-t border-[var(--line)]">
              <div className="flex gap-2">
                <input
                  id="checkout-promo-code"
                  aria-label="Promotional discount code"
                  type="text"
                  placeholder="Promo code"
                  value={promoCode}
                  onChange={(e) => {
                    setPromoCode(e.target.value);
                    setPromoError(null);
                  }}
                  className="field text-xs py-1.5 uppercase font-mono min-h-[44px]"
                />
                <button type="submit" className="btn-ghost shrink-0 text-xs px-3 min-h-[44px]">
                  Apply
                </button>
              </div>
              {promoError && <p className="field-error text-[11px] mt-1">{promoError}</p>}
              {appliedPromo && (
                <p className="text-[11px] text-[var(--mint-deep)] font-semibold mt-1">
                  ✓ Code {appliedPromo} applied (10% discount)
                </p>
              )}
            </form>

            {/* Totals Breakdown */}
            <div className="space-y-2 border-t border-[var(--line)] pt-3 text-xs">
              <div className="flex justify-between text-[var(--muted)]">
                <span>Subtotal</span>
                <span>{formatPrice(totals.subtotal, "USD")}</span>
              </div>
              <div className="flex justify-between text-[var(--muted)]">
                <span>Shipping ({selectedShippingMethod.name})</span>
                <span>
                  {selectedShippingMethod.price === 0 ? "FREE" : formatPrice(selectedShippingMethod.price, "USD")}
                </span>
              </div>
              <div className="flex justify-between text-[var(--muted)]">
                <span>Estimated Sales Tax (8.25%)</span>
                <span>{formatPrice(totals.taxAmount, "USD")}</span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="flex justify-between text-[var(--mint-deep)] font-semibold">
                  <span>Discount ({appliedPromo})</span>
                  <span>-{formatPrice(totals.discountAmount, "USD")}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline border-t border-[var(--line)] pt-2 text-sm font-bold">
                <span>Total</span>
                <span className="text-lg font-bold text-[var(--brand-deep)]">
                  {formatPrice(totals.total, "USD")}
                </span>
              </div>
            </div>

            {/* Security Guarantee Box */}
            <div className="rounded-xl bg-[var(--surface-sunken)] p-3 border border-[var(--line)] space-y-1.5 text-[11px] text-[var(--muted)]">
              <div className="flex items-center gap-1.5 font-semibold text-[var(--foreground)]">
                <svg className="w-4 h-4 text-[var(--brand-deep)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                <span>30-Day Money-Back Guarantee</span>
              </div>
              <p>
                Not satisfied with your hardware or terminal subscription? Full refund within 30 days, no questions asked.
              </p>
            </div>
          </div>
        </aside>
      </div>

      {/* -----------------------------------------------------------------
          MOBILE STICKY THUMB-ZONE CTA DOCK
          - Kept within thumb reach in lower half of screen
          - Ensures CTA is visible without scrolling on payment step
          - Minimum 44x44px touch target
         ----------------------------------------------------------------- */}
      <div className="fixed bottom-0 left-0 right-0 z-40 block lg:hidden border-t border-[var(--line)] bg-[var(--surface)]/95 p-3.5 shadow-2xl backdrop-blur-md pb-[max(0.85rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3 max-w-md mx-auto">
          <div className="flex flex-col">
            <span className="text-[10px] uppercase font-semibold text-[var(--muted)]">Total Due</span>
            <span className="text-base font-bold text-[var(--brand-deep)]">
              {formatPrice(totals.total, "USD")}
            </span>
          </div>

          {step === 1 && (
            <button
              type="button"
              onClick={(e) => handleProceedToPayment(e)}
              className="btn-primary min-h-[44px] px-5 text-sm font-bold shadow-md flex-1"
            >
              Continue to Payment
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              onClick={(e) => handleProceedToReview(e)}
              className="btn-primary min-h-[44px] px-5 text-sm font-bold shadow-md flex-1"
            >
              Continue to Review
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={(e) => handlePlaceOrder(e)}
              className="btn-primary min-h-[44px] px-5 text-sm font-bold shadow-md flex-1"
            >
              {isSubmitting ? "Processing…" : `Place Order — ${formatPrice(totals.total, "USD")}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
