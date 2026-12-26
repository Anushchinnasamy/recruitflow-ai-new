import { BadgeIndianRupee, Gift } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { benefitsList, formatFixedVariable, formatSalary } from '@/lib/salary'
import { cn } from '@/lib/utils'
import type { SalaryFields } from '@/types'

/** One-line salary, e.g. "₹12–18 LPA" or "Not disclosed". */
export function SalaryLine({
  salary,
  ignoreDisclosed = false,
  className,
  iconClassName,
}: {
  salary: SalaryFields | null | undefined
  ignoreDisclosed?: boolean
  className?: string
  iconClassName?: string
}) {
  const label = formatSalary(salary, { ignoreDisclosed })
  const undisclosed = label === 'Not disclosed'
  return (
    <span
      className={cn('inline-flex items-center gap-1', undisclosed && 'text-ink-faint', className)}
      title={undisclosed ? 'Salary not disclosed for this role' : `CTC ${label}`}
    >
      <BadgeIndianRupee className={cn('h-3.5 w-3.5 shrink-0', iconClassName)} />
      {undisclosed ? 'Salary not disclosed' : label}
      {ignoreDisclosed && salary?.salaryDisclosed === false && !undisclosed && (
        <span className="text-[11px] font-normal text-ink-faint">(hidden from candidates)</span>
      )}
    </span>
  )
}

/** Full salary package block for detail pages: range, fixed/variable split, benefits. */
export function SalaryPackage({
  salary,
  ignoreDisclosed = false,
  className,
}: {
  salary: SalaryFields | null | undefined
  ignoreDisclosed?: boolean
  className?: string
}) {
  const disclosed = salary?.salaryDisclosed !== false || ignoreDisclosed
  const split = disclosed ? formatFixedVariable(salary) : null
  const benefits = disclosed ? benefitsList(salary?.benefits) : []
  return (
    <div className={className}>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <SalaryLine salary={salary} ignoreDisclosed={ignoreDisclosed} className="font-semibold text-ink" />
        {split && <span className="text-ink-tertiary">· {split}</span>}
      </p>
      {benefits.length > 0 && (
        <div className="mt-2.5">
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-ink-tertiary">
            <Gift className="h-3.5 w-3.5" /> Benefits
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {benefits.map((b) => (
              <Badge key={b} variant="neutral">{b}</Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
