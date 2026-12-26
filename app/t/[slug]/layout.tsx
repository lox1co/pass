import type { Metadata } from "next";
import type { ReactNode } from "react";
import { loadTenant } from "@/presentation/http/pages";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const tenant = await loadTenant((await params).slug);
  return { title: { absolute: tenant.settings.props.name } };
}

export default function TenantLayout({ children }: { children: ReactNode }) {
  return children;
}
