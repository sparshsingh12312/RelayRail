import { Check, ChevronDown, Search } from 'lucide-react';
import { useId, useMemo, useRef, useState } from 'react';

export interface Option {
  value: string;
  label: string;
  hint?: string;
  /** Extra words that should match in search but are not shown (an old city name, say). */
  keywords?: string;
}

/** Rows shown at once; long lists (7,000+ stations) are narrowed by typing. */
const MAX_ROWS = 60;

/** Best matches first: exact code, then name prefix, then a word in the name, then anywhere. */
function rank(o: Option, s: string): number {
  const label = o.label.toLowerCase();
  const code = o.value.toLowerCase();
  if (code === s) return 0;
  if (label.startsWith(s)) return 1;
  if (label.includes(` ${s}`) || code.startsWith(s)) return 2;
  if (`${label} ${code} ${o.hint ?? ''} ${o.keywords ?? ''}`.toLowerCase().includes(s)) return 3;
  return -1;
}

interface Props {
  label: string;
  placeholder: string;
  options: Option[];
  value: string | null;
  onChange: (value: string) => void;
  disabled?: boolean;
  testId?: string;
}

/** A searchable picker (ARIA combobox + listbox) with big tap targets. */
export function Picker({ label, placeholder, options, value, onChange, disabled, testId }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const selected = options.find((o) => o.value === value);
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return options;
    const scored: [number, number, Option][] = [];
    options.forEach((o, i) => {
      const r = rank(o, s);
      if (r >= 0) scored.push([r, i, o]);
    });
    // Within a rank, keep the caller's order (busier stations first).
    return scored.sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(([, , o]) => o);
  }, [options, q]);
  const filtered = matches.slice(0, MAX_ROWS);

  const choose = (o: Option) => {
    onChange(o.value);
    setOpen(false);
    setQ('');
  };

  return (
    <div className="relative" data-testid={testId}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-haze">
        {label}
      </label>
      {!open ? (
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => {
            setOpen(true);
            setActive(0);
            requestAnimationFrame(() => input.current?.focus());
          }}
          className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 text-left text-[15px] text-ink disabled:opacity-40"
        >
          <span className={selected ? '' : 'text-haze'}>
            {selected ? (
              <>
                {selected.label}
                {selected.hint && <span className="ml-2 text-sm text-haze">{selected.hint}</span>}
              </>
            ) : (
              placeholder
            )}
          </span>
          <ChevronDown size={18} aria-hidden="true" className="text-haze" />
        </button>
      ) : (
        <div className="rounded-xl border border-white/20 bg-dusk">
          <div className="flex items-center gap-2 px-3.5">
            <Search size={16} aria-hidden="true" className="text-haze" />
            <input
              id={id}
              ref={input}
              role="combobox"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={
                filtered[active] ? `${id}-${filtered[active].value}` : undefined
              }
              aria-autocomplete="list"
              value={q}
              placeholder="Type to search"
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onBlur={() => window.setTimeout(() => setOpen(false), 150)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActive((a) => Math.min(filtered.length - 1, a + 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActive((a) => Math.max(0, a - 1));
                } else if (e.key === 'Enter' && filtered[active]) {
                  e.preventDefault();
                  choose(filtered[active]);
                } else if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
              className="min-h-12 w-full bg-transparent text-[15px] text-ink placeholder:text-haze focus:outline-none"
            />
          </div>
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            className="max-h-64 overflow-auto border-t border-white/10 py-1"
          >
            {filtered.length === 0 && (
              <li className="px-3.5 py-3 text-sm text-haze">
                No match. Try a station or train name.
              </li>
            )}
            {matches.length > MAX_ROWS && !q.trim() && (
              <li className="px-3.5 pt-1 pb-2 text-xs text-haze">
                Showing the busiest. Type a name or code to search all {matches.length}.
              </li>
            )}
            {filtered.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${o.value}`}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
                className={`flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3.5 text-[15px] ${i === active ? 'bg-white/[0.08]' : ''}`}
              >
                <span>
                  {o.label}
                  {o.hint && <span className="ml-2 text-sm text-haze">{o.hint}</span>}
                </span>
                {o.value === value && <Check size={16} aria-hidden="true" />}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
