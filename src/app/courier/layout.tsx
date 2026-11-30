import type { Metadata } from "next";

export const metadata: Metadata = { title: "Кабінет кур'єра — DBJU" };

export default function CourierLayout({ children }: { children: React.ReactNode }) {
  return children;
}
