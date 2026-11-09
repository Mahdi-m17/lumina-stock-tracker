import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  ACCEPTED_PAYMENT_METHODS,
  calculateOrderTotals,
  DEFAULT_CART_ITEMS,
  detectCardBrand,
  formatCardNumber,
  formatExpiryDate,
  validateLuhn,
} from "@/lib/checkout";

describe("E-Commerce Checkout Flow Checklist Verification", () => {
  const checkoutShellSource = fs.readFileSync(
    path.join(process.cwd(), "src/components/CheckoutShell.tsx"),
    "utf-8",
  );
  const checkoutFlowSource = fs.readFileSync(
    path.join(process.cwd(), "src/components/CheckoutFlow.tsx"),
    "utf-8",
  );
  const checkoutPageSource = fs.readFileSync(
    path.join(process.cwd(), "src/app/checkout/page.tsx"),
    "utf-8",
  );

  describe("Checkout Page Integration", () => {
    it("wraps CheckoutFlow inside CheckoutShell on the /checkout route", () => {
      assert.ok(
        checkoutPageSource.includes("<CheckoutShell>"),
        "Checkout page must wrap flow in CheckoutShell",
      );
      assert.ok(
        checkoutPageSource.includes("<CheckoutFlow />"),
        "Checkout page must render CheckoutFlow",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 1. Strip Site Navigation from Checkout (Logo as Only Escape)
  // --------------------------------------------------------------------------
  describe("1. Strip Site Navigation from Checkout (Logo as Only Escape)", () => {
    it("ensures standard site header navigation and search bar are stripped from checkout layout", () => {
      // CheckoutShell replaces standard AppShell/SiteHeader
      assert.ok(
        !checkoutShellSource.includes("SiteHeader"),
        "CheckoutShell must not include standard SiteHeader",
      );
      assert.ok(
        !checkoutShellSource.includes("SearchBar"),
        "CheckoutShell must not include SearchBar",
      );
      assert.ok(
        !checkoutShellSource.includes('href="/markets"'),
        "CheckoutShell must not link to market navigation menus",
      );
      assert.ok(
        !checkoutShellSource.includes('href="/dashboard"'),
        "CheckoutShell must not link to dashboard menus",
      );
    });

    it("ensures the brand logo is the sole escape route linking back to the store", () => {
      // Logo link pointing to '/'
      assert.ok(
        checkoutShellSource.includes('href="/"'),
        "Must include a link back to store root",
      );
      assert.ok(
        checkoutShellSource.includes("Return to store") ||
          checkoutShellSource.includes("LuminaMark"),
        "Must feature brand logo with explicit return to store label",
      );
    });

    it("displays secure checkout trust indicators in distraction-free header", () => {
      assert.ok(
        checkoutShellSource.includes("256-Bit SSL Encrypted Checkout") ||
          checkoutShellSource.includes("Secure Checkout"),
        "Must display SSL / secure checkout badge in header",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 2. Literal Progress Bar Matching Actual Steps
  // --------------------------------------------------------------------------
  describe("2. Literal Progress Bar Matching Actual Steps", () => {
    it("renders a literal progress bar element with progressbar role and aria-valuenow", () => {
      assert.ok(
        checkoutFlowSource.includes('role="progressbar"'),
        "Must include an element with role='progressbar'",
      );
      assert.ok(
        checkoutFlowSource.includes("aria-valuenow={progressPercentage}"),
        "Must dynamically set aria-valuenow to actual percentage",
      );
      assert.ok(
        checkoutFlowSource.includes("literal-progress-bar"),
        "Must declare literal-progress-bar class",
      );
    });

    it("calculates exact progress matching actual checkout stages (33%, 66%, 100%)", () => {
      assert.ok(
        checkoutFlowSource.includes("step === 1 ? 33 : step === 2 ? 66 : 100"),
        "Progress percentages must literally match the 3 checkout steps (33%, 66%, 100%)",
      );
    });

    it("displays readable step titles matching checkout progression", () => {
      assert.ok(
        checkoutFlowSource.includes("1. Customer & Shipping"),
        "Must label Step 1 as Customer & Shipping",
      );
      assert.ok(
        checkoutFlowSource.includes("2. Payment & Billing"),
        "Must label Step 2 as Payment & Billing",
      );
      assert.ok(
        checkoutFlowSource.includes("3. Review & Place Order"),
        "Must label Step 3 as Review & Place Order",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 3. Hide Address Line 2 Behind a Link; Use Single "Full Name" Field
  // --------------------------------------------------------------------------
  describe("3. Hide Address Line 2 Behind Link & Single Full Name Field", () => {
    it("provides a single Full Name field instead of separate first/last name fields", () => {
      assert.ok(
        checkoutFlowSource.includes('label htmlFor="shipping-fullname"'),
        "Must have label for Full Name",
      );
      assert.ok(
        checkoutFlowSource.includes('id="shipping-fullname"'),
        "Must have input with id='shipping-fullname'",
      );
      assert.ok(
        checkoutFlowSource.includes('autoComplete="name"'),
        "Must use standard autoComplete='name' for single full name field",
      );
      assert.ok(
        !checkoutFlowSource.includes('id="shipping-firstname"'),
        "Must not split name into first name field",
      );
      assert.ok(
        !checkoutFlowSource.includes('id="shipping-lastname"'),
        "Must not split name into last name field",
      );
    });

    it("hides Address Line 2 behind an accessible text link by default", () => {
      assert.ok(
        checkoutFlowSource.includes("showAddressLine2"),
        "Must manage visibility of Address Line 2 via state",
      );
      assert.ok(
        checkoutFlowSource.includes("+ Add apartment, suite, unit, or floor (optional)"),
        "Must feature text button to reveal Address Line 2",
      );
      assert.ok(
        checkoutFlowSource.includes('autoComplete="address-line2"'),
        "Address line 2 must support standard autoComplete='address-line2'",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 4. Default "Shipping = Billing" to Eliminate Redundant Typing
  // --------------------------------------------------------------------------
  describe("4. Default 'Shipping = Billing'", () => {
    it("defaults 'billingSameAsShipping' state to true to eliminate redundant typing", () => {
      assert.ok(
        checkoutFlowSource.includes("const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);"),
        "billingSameAsShipping must be true by default",
      );
    });

    it("renders checkbox with explicit 'Billing address is the same as shipping address' label", () => {
      assert.ok(
        checkoutFlowSource.includes("Billing address is the same as shipping address"),
        "Must display 'Billing address is the same as shipping address' checkbox label",
      );
      assert.ok(
        checkoutFlowSource.includes("checked={billingSameAsShipping}"),
        "Checkbox must be bound to billingSameAsShipping state",
      );
    });

    it("only renders separate billing address fields when explicitly unchecked", () => {
      assert.ok(
        checkoutFlowSource.includes("!billingSameAsShipping && ("),
        "Billing address fields must only be shown when unchecked",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 5. Preselect Most Popular Payment Method
  // --------------------------------------------------------------------------
  describe("5. Preselect Most Popular Payment Method", () => {
    it("preselects credit_card by default in payment method state", () => {
      assert.ok(
        checkoutFlowSource.includes('const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>("credit_card");'),
        "paymentMethod state must default to 'credit_card'",
      );
    });

    it("displays 'Most Popular' badge on the credit card option", () => {
      assert.ok(
        checkoutFlowSource.includes("Most Popular"),
        "Credit card option must display 'Most Popular' badge",
      );
      assert.ok(
        checkoutFlowSource.includes('checked={paymentMethod === "credit_card"}'),
        "Credit card radio input must be checked by default",
      );
    });

    it("supports digital wallet and PayPal alternative payment options", () => {
      assert.ok(
        checkoutFlowSource.includes("express_wallet"),
        "Must offer Apple Pay / Google Pay express wallet option",
      );
      assert.ok(
        checkoutFlowSource.includes("paypal"),
        "Must offer PayPal payment option",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 6. Auto-Format Card Numbers & Luhn Checksum Validation
  // --------------------------------------------------------------------------
  describe("6. Auto-Format Card Numbers & Luhn Validation", () => {
    it("validates credit cards using Luhn Algorithm (Mod 10 Checksum)", () => {
      // Standard valid test card numbers (Luhn compliant)
      assert.equal(validateLuhn("4242 4242 4242 4242"), true);
      assert.equal(validateLuhn("4012 8888 8888 1881"), true);
      assert.equal(validateLuhn("3782 822463 10005"), true); // Amex
      assert.equal(validateLuhn("5555 5555 5555 4444"), true); // Mastercard

      // Invalid test card numbers (Luhn non-compliant)
      assert.equal(validateLuhn("4242 4242 4242 4241"), false);
      assert.equal(validateLuhn("1234 5678 9012 3456"), false);
      assert.equal(validateLuhn("1111 1111 1111 1111"), false);
      assert.equal(validateLuhn("0000 0000 0000 0000"), true); // All 0s is mathematically 0%10=0
      assert.equal(validateLuhn("123"), false); // Too short
    });

    it("auto-formats card numbers with appropriate space groupings", () => {
      // Standard 16-digit card formatted as 4-4-4-4
      assert.equal(formatCardNumber("4242424242424242"), "4242 4242 4242 4242");
      assert.equal(formatCardNumber("5555444433332222"), "5555 4444 3333 2222");

      // American Express (starts with 34/37) formatted as 4-6-5
      assert.equal(formatCardNumber("378282246310005"), "3782 822463 10005");
      assert.equal(formatCardNumber("340012345678901"), "3400 123456 78901");
    });

    it("detects card brand automatically from prefix", () => {
      assert.equal(detectCardBrand("4242424242424242"), "visa");
      assert.equal(detectCardBrand("5105105105105100"), "mastercard");
      assert.equal(detectCardBrand("378282246310005"), "amex");
      assert.equal(detectCardBrand("6011000000000000"), "discover");
    });

    it("auto-formats expiration dates to MM / YY", () => {
      assert.equal(formatExpiryDate("12"), "12");
      assert.equal(formatExpiryDate("1228"), "12 / 28");
      assert.equal(formatExpiryDate("0526"), "05 / 26");
    });

    it("provides specific, actionable error message when card checksum fails", () => {
      assert.ok(
        checkoutFlowSource.includes("Invalid card number (checksum failed). Please check the digits."),
        "Must provide actionable Luhn checksum failure error message",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 7. Label Final Button Explicitly ("Place Order") Not "Continue"
  // --------------------------------------------------------------------------
  describe("7. Label Final Button Explicitly ('Place Order')", () => {
    it("uses intermediate 'Continue' labels for preliminary navigation steps", () => {
      assert.ok(
        checkoutFlowSource.includes("Continue to Payment"),
        "Step 1 button must be 'Continue to Payment'",
      );
      assert.ok(
        checkoutFlowSource.includes("Continue to Review"),
        "Step 2 button must be 'Continue to Review'",
      );
    });

    it("labels the final submission button explicitly as 'Place Order', NEVER 'Continue'", () => {
      assert.ok(
        checkoutFlowSource.includes("Place Order —"),
        "Final step button must explicitly say 'Place Order — [Total]'",
      );
      assert.ok(
        checkoutFlowSource.includes("By clicking <strong>Place Order</strong>"),
        "Legal notice must confirm action as 'Place Order'",
      );
      // Ensure the final step button text is NOT generic 'Continue'
      assert.ok(
        !checkoutFlowSource.includes('>Continue</button>'),
        "Must not use bare 'Continue' on final action",
      );
    });
  });

  // --------------------------------------------------------------------------
  // 8. Display Accepted Payment Methods on Cart/Checkout Entry Page
  // --------------------------------------------------------------------------
  describe("8. Display Accepted Payment Methods on Entry Page", () => {
    it("displays accepted payment methods banner near top of checkout entry", () => {
      assert.ok(
        checkoutFlowSource.includes("Accepted Payment Methods"),
        "Must feature an 'Accepted Payment Methods' section",
      );
      assert.ok(
        checkoutFlowSource.includes("ACCEPTED_PAYMENT_METHODS.map"),
        "Must map over accepted payment methods list",
      );
    });

    it("includes major card brands and digital wallet providers in accepted methods list", () => {
      const ids = ACCEPTED_PAYMENT_METHODS.map((m) => m.id);
      assert.ok(ids.includes("visa"), "Must include Visa");
      assert.ok(ids.includes("mastercard"), "Must include Mastercard");
      assert.ok(ids.includes("amex"), "Must include Amex");
      assert.ok(ids.includes("discover"), "Must include Discover");
      assert.ok(ids.includes("apple_pay"), "Must include Apple Pay");
      assert.ok(ids.includes("google_pay"), "Must include Google Pay");
      assert.ok(ids.includes("paypal"), "Must include PayPal");
    });
  });

  // --------------------------------------------------------------------------
  // 9. Keep Order Summary Visible Throughout the Flow
  // --------------------------------------------------------------------------
  describe("9. Keep Order Summary Visible Throughout the Flow", () => {
    it("renders persistent order summary column on desktop throughout all steps", () => {
      assert.ok(
        checkoutFlowSource.includes("<aside className=\"lg:col-span-5 sticky top-6 space-y-4\">"),
        "Desktop aside order summary must be sticky and positioned alongside the form",
      );
      assert.ok(
        checkoutFlowSource.includes("Order Summary"),
        "Summary must be clearly titled 'Order Summary'",
      );
      assert.ok(
        checkoutFlowSource.includes("items.map((item)"),
        "Must render line items in order summary",
      );
    });

    it("renders collapsible summary accordion on mobile with always-visible total", () => {
      assert.ok(
        checkoutFlowSource.includes("block lg:hidden"),
        "Must include mobile order summary view",
      );
      assert.ok(
        checkoutFlowSource.includes("mobileSummaryOpen"),
        "Must toggle mobile summary accordion details",
      );
      assert.ok(
        checkoutFlowSource.includes("formatPrice(totals.total, \"USD\")"),
        "Must display grand total prominently",
      );
    });

    it("calculates totals accurately (subtotal, shipping, taxes, promo discount)", () => {
      const calculation = calculateOrderTotals({
        items: DEFAULT_CART_ITEMS,
        shippingFee: 0,
        discountPercentage: 10,
        taxRate: 0.0825,
      });

      // Subtotal: 65 + 120 = 185
      assert.equal(calculation.subtotal, 185);
      // 10% discount: 18.50
      assert.equal(calculation.discountAmount, 18.5);
      // Taxable: 185 - 18.50 = 166.50. Tax at 8.25%: 13.74
      assert.equal(calculation.taxAmount, 13.74);
      // Total: 166.50 + 13.74 + 0 = 180.24
      assert.equal(calculation.total, 180.24);
    });
  });
});
