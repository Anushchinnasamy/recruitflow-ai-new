import { useMemo, useRef, useState } from 'react'
import { Check, Plus, Search, Sparkles, X } from 'lucide-react'
import { canonicalSkill, searchSkills } from '@/lib/skills'
import { cn } from '@/lib/utils'

export function SkillCombobox({
  skills,
  onChange,
}: {
  skills: string[]
  onChange: (skills: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const suggestions = useMemo(() => searchSkills(query, skills, 8), [query, skills])
  const exact = suggestions.some((s) => s.name.toLowerCase() === query.trim().toLowerCase())
  const showCustom = query.trim().length > 1 && !exact && !skills.some((s) => s.toLowerCase() === query.trim().toLowerCase())
  const optionCount = suggestions.length + (showCustom ? 1 : 0)

  const add = (raw: string) => {
    const skill = canonicalSkill(raw)
    if (!skill || skills.some((s) => s.toLowerCase() === skill.toLowerCase())) return
    onChange([...skills, skill])
    setQuery('')
    setHighlight(0)
    inputRef.current?.focus()
  }

  const chooseHighlighted = () => {
    if (highlight < suggestions.length) add(suggestions[highlight].name)
    else if (showCustom) add(query)
  }

  return (
    <div>
      <div className="flex min-h-12 flex-wrap items-center gap-1.5 rounded-2xl border border-border-strong bg-base-elevated px-2.5 py-2 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition focus-within:border-accent-500 focus-within:ring-4 focus-within:ring-accent-500/10">
        {skills.map((skill) => (
          <span
            key={skill}
            className="inline-flex items-center gap-1 rounded-full bg-accent-50 py-1.5 pl-3 pr-1.5 text-xs font-semibold text-accent-700 ring-1 ring-inset ring-accent-100"
          >
            {skill}
            <button
              type="button"
              onClick={() => onChange(skills.filter((s) => s !== skill))}
              className="rounded-full p-0.5 text-accent-500 transition hover:bg-accent-100 hover:text-accent-800"
              aria-label={`Remove ${skill}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <div className="relative min-w-44 flex-1">
          <Search className="pointer-events-none absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <input
            ref={inputRef}
            id="profile-skill"
            role="combobox"
            aria-expanded={open}
            aria-controls="skill-suggestions"
            aria-activedescendant={open && optionCount ? `skill-option-${highlight}` : undefined}
            autoComplete="off"
            value={query}
            onFocus={() => setOpen(true)}
            onBlur={() => window.setTimeout(() => setOpen(false), 140)}
            onChange={(e) => {
              setQuery(e.target.value)
              setOpen(true)
              setHighlight(0)
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setOpen(true)
                setHighlight((h) => Math.min(h + 1, Math.max(optionCount - 1, 0)))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setHighlight((h) => Math.max(h - 1, 0))
              } else if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault()
                if (open && optionCount) chooseHighlighted()
                else if (query.trim()) add(query)
              } else if (e.key === 'Escape') {
                setOpen(false)
              } else if (e.key === 'Backspace' && !query && skills.length) {
                onChange(skills.slice(0, -1))
              }
            }}
            placeholder={skills.length ? 'Search and add another skill…' : 'Search skills — try “spring”, “react”, “rag”…'}
            className="h-9 w-full bg-transparent pl-8 pr-2 text-sm text-ink outline-none placeholder:text-ink-faint"
          />
        </div>
      </div>

      <div className="relative">
        {open && (
          <div
            id="skill-suggestions"
            role="listbox"
            className="absolute z-30 mt-2 w-full overflow-hidden rounded-2xl border border-border bg-base-elevated p-1.5 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.35)]"
          >
            <p className="flex items-center gap-1.5 px-3 pb-1.5 pt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-faint">
              <Sparkles className="h-3.5 w-3.5 text-accent-500" />
              {query.trim() ? 'Smart matches' : 'Popular skills'}
            </p>
            {suggestions.map((skill, i) => (
              <button
                key={skill.name}
                id={`skill-option-${i}`}
                role="option"
                aria-selected={highlight === i}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setHighlight(i)}
                onClick={() => add(skill.name)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition',
                  highlight === i ? 'bg-accent-50' : 'bg-base-elevated',
                )}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-base-raised text-xs font-bold text-accent-700">
                  {skill.name.slice(0, 2).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{skill.name}</span>
                  <span className="block text-xs text-ink-tertiary">{skill.category}</span>
                </span>
                {highlight === i && <Check className="h-4 w-4 text-accent-600" />}
              </button>
            ))}
            {showCustom && (
              <button
                id={`skill-option-${suggestions.length}`}
                role="option"
                aria-selected={highlight === suggestions.length}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setHighlight(suggestions.length)}
                onClick={() => add(query)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition',
                  highlight === suggestions.length ? 'bg-accent-50' : 'bg-base-elevated',
                )}
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-600 text-white">
                  <Plus className="h-4 w-4" />
                </span>
                <span className="text-sm text-ink">
                  Add <span className="font-semibold">“{query.trim()}”</span>
                </span>
              </button>
            )}
            {!optionCount && (
              <p className="px-3 py-4 text-sm text-ink-tertiary">No matches. Press Enter to add it as a custom skill.</p>
            )}
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-ink-tertiary">
        {skills.length < 3
          ? `Add ${3 - skills.length} more skill${3 - skills.length === 1 ? '' : 's'} to unlock personalised recommendations.`
          : 'Great — your skills can now power job recommendations.'}
      </p>
    </div>
  )
}
