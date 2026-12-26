import { useQuery } from '@tanstack/react-query'
import { matchingApi } from '@/lib/api'

// Ranking is async server-side (event-driven outbox + cache design, Kafka/Redis-ready);
// poll while matches are empty, with a generous ceiling so it never polls forever.
const MAX_POLL_ATTEMPTS = 100

/** Poll while this query's own data is empty — ranking writes the shortlist atomically. */
export function useMatches(jobId: string | undefined) {
  return useQuery({
    queryKey: ['matches', jobId],
    queryFn: () => matchingApi.matches(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const stillEmpty = (query.state.data?.content.length ?? 0) === 0
      return stillEmpty && query.state.dataUpdateCount < MAX_POLL_ATTEMPTS ? 3000 : false
    },
  })
}

/**
 * Same cross-query race as useMatches, fixed the same way - but exceptions can
 * legitimately stay empty forever even after ranking finishes (a job where nothing
 * tripped a deterministic rule), so "own data still empty" isn't a valid stop
 * condition here the way it is for matches. Instead this keys off whether *matches*
 * has data yet, passed in explicitly - matches and exceptions are populated by the
 * same atomic backend write (exceptions is just a filtered view of the same table),
 * so "matches has arrived" is exactly the right - and race-free, since it reads
 * matches' own already-resolved data rather than a third query's independent poll -
 * signal that exceptions' final answer is available too.
 */
export function useExceptions(jobId: string | undefined, matchesHaveArrived: boolean) {
  return useQuery({
    queryKey: ['exceptions', jobId],
    queryFn: () => matchingApi.exceptions(jobId!),
    enabled: !!jobId,
    refetchInterval: (query) =>
      !matchesHaveArrived && query.state.dataUpdateCount < MAX_POLL_ATTEMPTS ? 3000 : false,
  })
}
