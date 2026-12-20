import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export function useStations() {
  const q = useQuery({ queryKey: ['stations'], queryFn: api.stations, staleTime: Infinity });
  const byCode = new Map((q.data ?? []).map((s) => [s.code, s]));
  const name = (code: string) => byCode.get(code)?.name ?? code;
  return { ...q, name, byCode };
}
