import type { Metadata } from "next";
import { CheckoutShell } from "@/components/CheckoutShell";
import { CheckoutFlow } from "@/components/CheckoutFlow";

export const metadata: Metadata = {
  title: "Secure Checkout — Lumina Store",
  description: "Complete your order with 256-bit encrypted checkout and zero transaction fees.",
};

export default function CheckoutPage() {
  return (
    <CheckoutShell>
      <CheckoutFlow />
    </CheckoutShell>
  );
}
