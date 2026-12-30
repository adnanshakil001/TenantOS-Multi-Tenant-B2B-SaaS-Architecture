import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthProvider';

export function RequirePermission({
  permission,
  children,
}: {
  permission: string;
  children: ReactNode;
}) {
  const { can } = useAuth();
  const location = useLocation();

  if (!can(permission)) {
    return (
      <Navigate
        to="/access-denied"
        replace
        state={{ from: location.pathname, permission }}
      />
    );
  }

  return <>{children}</>;
}
