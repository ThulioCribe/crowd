import { useCallback, useEffect, useState } from 'react';
import { useAuth } from './auth';
import { supabase } from './supabase';

export type Role = 'patient' | 'doctor' | 'secretary';
export const isStaff = (r: Role | null) => r === 'doctor' || r === 'secretary';

/** Current user's role and whether they share their data with the doctor. */
export function useProfileAccess() {
  const { session } = useAuth();
  const [role, setRole] = useState<Role | null>(null);
  const [sharing, setSharing] = useState<boolean | null>(null);

  const refresh = useCallback(async () => {
    if (!session) {
      setRole(null);
      setSharing(null);
      return;
    }
    const { data } = await supabase.from('profiles').select('role, share_with_doctor').eq('id', session.user.id).maybeSingle();
    setRole((data?.role as Role) ?? 'patient');
    setSharing(!!data?.share_with_doctor);
  }, [session]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { role, sharing, refresh };
}

export async function setSharing(userId: string, share: boolean) {
  return supabase.from('profiles').upsert({ id: userId, share_with_doctor: share });
}
