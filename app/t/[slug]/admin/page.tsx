import { getRuntime } from "@/infrastructure/composition/runtime";
import { loadOwner, loadTenant } from "@/presentation/http/pages";
import { expectOk } from "@/presentation/http/route";
import { AdminTabs } from "@/presentation/ui/admin/AdminTabs";
import { Dashboard } from "@/presentation/ui/admin/Dashboard";
import { SettingsForm } from "@/presentation/ui/admin/SettingsForm";
import { ShopPoster } from "@/presentation/ui/admin/ShopPoster";
import { TeamPanel } from "@/presentation/ui/admin/TeamPanel";
import { ShopFrame } from "@/presentation/ui/shared/ShopFrame";
import { StaffNav } from "@/presentation/ui/staff/StaffNav";

export default async function AdminPage({ params }: { params: Promise<{ slug: string }> }) {
  const tenant = await loadTenant((await params).slug);
  const actor = await loadOwner(tenant);
  const { container, config } = getRuntime();
  const slug = tenant.slug.value;
  const { props } = tenant.settings;
  const url = `${config.appUrl}/t/${slug}`;
  const [dashboard, team, qrSvg] = await Promise.all([
    container.getDashboard.execute(actor, 30),
    container.listStaff.execute(actor),
    container.qr.toSvg(url),
  ]);
  const tabs = [
    {
      id: "summary",
      label: "Resumen",
      content: <Dashboard slug={slug} timeZone={props.timeZone} initial={expectOk(dashboard)} />,
    },
    { id: "poster", label: "QR del local", content: <ShopPoster shopName={props.name} url={url} qrSvg={qrSvg} /> },
    { id: "team", label: "Equipo", content: <TeamPanel slug={slug} team={expectOk(team)} /> },
    { id: "settings", label: "Ajustes", content: <SettingsForm slug={slug} initial={props} /> },
  ];
  return (
    <ShopFrame tenant={tenant} wide actions={<StaffNav slug={slug} owner current="admin" />}>
      <AdminTabs tabs={tabs} />
    </ShopFrame>
  );
}
