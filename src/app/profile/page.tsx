import { AccountPage } from "@/components/AccountPage";
import { SITE_NAME } from "@/lib/brand";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: `Profile — ${SITE_NAME}`,
};

export default function Page() {
  return <AccountPage />;
}
