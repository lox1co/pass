"use client";

import Link from "next/link";
import { ApiClient } from "../shared/api";
import { useAction } from "../shared/useAction";

interface Props {
  readonly slug: string;
  readonly owner: boolean;
  readonly current: "staff" | "admin";
}

export const StaffNav = ({ slug, owner, current }: Props) => {
  const { pending, run } = useAction();
  const logout = () =>
    run(async () => {
      await new ApiClient(slug).send("DELETE", "session");
      window.location.assign(`/t/${slug}/login`);
    });
  return (
    <nav className="staff-nav" aria-label="Equipo">
      {owner && (
        <>
          <Link href={`/t/${slug}/staff`} aria-current={current === "staff" ? "page" : undefined}>
            Caja
          </Link>
          <Link href={`/t/${slug}/admin`} aria-current={current === "admin" ? "page" : undefined}>
            Panel
          </Link>
        </>
      )}
      <button className="link" onClick={() => void logout()} disabled={pending}>
        Salir
      </button>
    </nav>
  );
};
