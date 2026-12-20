import type { ReactNode } from "react";
import { Navigate } from "react-router";
import { useSession } from "../../state/session";

export function RequireApproved({ children }: { children: ReactNode }) {
  const { session } = useSession();

  if (!session.verified || session.status !== "approved" || !session.profile) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
