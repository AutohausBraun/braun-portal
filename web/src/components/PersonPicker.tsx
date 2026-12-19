import { Check, ChevronDown, Search } from 'lucide-react'
import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Avatar } from '@/components/Avatar'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { findPeople } from '@/lib/absence-rules'

interface Person {
  id: string
  name: string
  team: string
}

/** Personenauswahl mit Suche nach Name oder Team, gruppiert nach Team; per Tastatur bedienbar. */
export function PersonPicker({ people, value, onChange, invalid = false, disabled = false }: {
  people: Person[]
  value: string
  onChange: (id: string) => void
  invalid?: boolean
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()
  const list = useRef<HTMLUListElement>(null)
  const selected = people.find((person) => person.id === value)

  // Treffer nach Team sortiert, damit die Gruppen zusammenstehen; innerhalb des Teams bleibt die Reihenfolge.
  const matches = useMemo(
    () => findPeople(people, query).sort((a, b) => a.team.localeCompare(b.team, 'de')),
    [people, query],
  )

  function choose(person: Person | undefined) {
    if (!person) return
    onChange(person.id)
    setOpen(false)
  }

  function move(by: number) {
    const next = Math.min(Math.max(active + by, 0), matches.length - 1)
    setActive(next)
    list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: 'nearest' })
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'ArrowDown') move(1)
    else if (event.key === 'ArrowUp') move(-1)
    else if (event.key === 'Enter') choose(matches[active])
    else return
    event.preventDefault()
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setQuery('')
          setActive(Math.max(0, people.findIndex((person) => person.id === value)))
        }
      }}
    >
      <PopoverTrigger
        disabled={disabled}
        aria-invalid={invalid}
        className="flex h-[38px] w-full items-center gap-2.5 rounded-lg border border-border-strong bg-surface-sunken px-2.5 text-left text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 aria-invalid:border-danger-text disabled:opacity-70"
      >
        {selected ? (
          <>
            <Avatar name={selected.name} size={24} />
            <span className="truncate font-medium text-text-strong">{selected.name}</span>
            <span className="truncate text-xs text-text-muted">{selected.team}</span>
          </>
        ) : (
          <span className="text-text-muted">Person wählen …</span>
        )}
        {!disabled && <ChevronDown className="ml-auto size-4 shrink-0 text-text-muted" />}
      </PopoverTrigger>

      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) gap-0 overflow-hidden p-0">
        <div className="flex items-center gap-2 border-b border-border px-3">
          <Search className="size-4 shrink-0 text-text-muted" />
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={matches[active] ? `${listId}-${matches[active].id}` : undefined}
            aria-label="Person suchen"
            placeholder="Name oder Team suchen"
            className="h-10 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-text-muted"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
              list.current?.scrollTo({ top: 0 })
            }}
            onKeyDown={onKeyDown}
          />
        </div>
        <ul ref={list} id={listId} role="listbox" aria-label="Personen" className="max-h-72 overflow-auto p-1">
          {matches.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-text-muted">Niemand gefunden.</li>}
          {matches.map((person, index) => (
            <li key={person.id} role="presentation">
              {(index === 0 || matches[index - 1]!.team !== person.team) && (
                <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold tracking-wide text-text-faint uppercase">{person.team}</p>
              )}
              <div
                id={`${listId}-${person.id}`}
                role="option"
                aria-selected={person.id === value}
                data-index={index}
                onMouseMove={() => setActive(index)}
                onClick={() => choose(person)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm ${index === active ? 'bg-border text-text-strong' : 'text-text-secondary'}`}
              >
                <Avatar name={person.name} size={22} />
                <span className="flex-1 truncate">{person.name}</span>
                {person.id === value && <Check className="size-4 text-primary" />}
              </div>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
