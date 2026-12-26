import { useQuery } from '@tanstack/react-query'
import { candidatesApi } from '@/lib/api'

/** HR candidate pool is read-only — candidates arrive via portal applications. */
export function useCandidates() {
  return useQuery({ queryKey: ['candidates'], queryFn: candidatesApi.list })
}
