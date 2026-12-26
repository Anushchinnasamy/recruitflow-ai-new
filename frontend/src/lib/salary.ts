import type { SalaryFields } from '@/types'

/** 1 LPA = ₹1,00,000 per annum. Form inputs are in LPA; the API stores annual rupees. */
export const LPA_IN_RUPEES = 100_000

export const SALARY_CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'] as const

export function lpaToAnnual(lpa: number | null | undefined): number | null {
  if (lpa == null || Number.isNaN(lpa) || lpa <= 0) return null
  return Math.round(lpa * LPA_IN_RUPEES)
}

export function annualToLpa(annual: number | null | undefined): number | '' {
  if (annual == null || Number.isNaN(annual) || annual <= 0) return ''
  // Keep up to 2 decimals (e.g. 12.5 LPA), trimming float noise.
  return Math.round((annual / LPA_IN_RUPEES) * 100) / 100
}

function trimNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100)
}

function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 })
      .formatToParts(0)
    return parts.find((p) => p.type === 'currency')?.value ?? currency
  } catch {
    return currency
  }
}

export interface FormatSalaryOptions {
  /** HR/internal views may show the package even when not disclosed to candidates. */
  ignoreDisclosed?: boolean
}

/**
 * "₹12–18 LPA" / "₹15 LPA" for INR, compact annual amount for other currencies,
 * and "Not disclosed" when salaryDisclosed is false or no range is set.
 */
export function formatSalary(salary: SalaryFields | null | undefined, opts: FormatSalaryOptions = {}): string {
  if (!salary) return 'Not disclosed'
  if (salary.salaryDisclosed === false && !opts.ignoreDisclosed) return 'Not disclosed'
  const min = salary.salaryMin ?? null
  const max = salary.salaryMax ?? null
  if (min == null && max == null) return 'Not disclosed'
  const currency = (salary.salaryCurrency || 'INR').toUpperCase()

  if (currency === 'INR') {
    const lo = min != null ? trimNumber(min / LPA_IN_RUPEES) : null
    const hi = max != null ? trimNumber(max / LPA_IN_RUPEES) : null
    if (lo && hi) return lo === hi ? `₹${lo} LPA` : `₹${lo}–${hi} LPA`
    return lo ? `₹${lo}+ LPA` : `Up to ₹${hi} LPA`
  }

  const fmt = (v: number) =>
    new Intl.NumberFormat('en', { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(v)
  if (min != null && max != null) return min === max ? `${fmt(min)} / yr` : `${fmt(min)}–${fmt(max)} / yr`
  if (min != null) return `${fmt(min)}+ / yr`
  return `Up to ${fmt(max as number)} / yr`
}

export function hasSalary(salary: SalaryFields | null | undefined): boolean {
  return !!salary && (salary.salaryMin != null || salary.salaryMax != null)
}

export function benefitsList(benefits: SalaryFields['benefits']): string[] {
  if (!benefits) return []
  if (Array.isArray(benefits)) return benefits.map((b) => b.trim()).filter(Boolean)
  return benefits.split(/[\n,;•·]/).map((b) => b.trim()).filter(Boolean)
}

/** "80% fixed · 20% variable" or null when neither component is set. */
export function formatFixedVariable(salary: SalaryFields | null | undefined): string | null {
  if (!salary) return null
  const parts: string[] = []
  if (salary.salaryFixed != null) parts.push(`${trimNumber(salary.salaryFixed)}% fixed`)
  if (salary.salaryVariable != null) parts.push(`${trimNumber(salary.salaryVariable)}% variable`)
  return parts.length ? parts.join(' · ') : null
}

export { currencySymbol }
