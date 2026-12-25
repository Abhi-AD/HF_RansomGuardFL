import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type Option = { value: string; label: string; group: string };

type Props = {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
};

/** A dropdown that narrows as you type. Arrows move, Enter picks, Escape closes. */
export function SearchSelect({ label, options, value, onChange }: Props) {
  const id = useId();
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const wanted = query.trim().toLowerCase();
  const found = options.filter((o) => o.label.toLowerCase().includes(wanted));
  const current = options.find((o) => o.value === value)?.label ?? value;

  const show = () => {
    setQuery("");
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const pick = (option: Option) => {
    onChange(option.value);
    setOpen(false);
  };

  useEffect(() => {
    if (open) list.current?.querySelector(".active")?.scrollIntoView({ block: "nearest" });
  }, [open, active, wanted]);

  const keys = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return show();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((i) => Math.min(found.length - 1, Math.max(0, i + step)));
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      if (found[active]) pick(found[active]!);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className="search-select">
      <label htmlFor={id}>{label}</label>
      <div>
        <input id={id} type="text" role="combobox" autoComplete="off" spellCheck={false}
          aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={open && found[active] ? `${id}-${active}` : undefined}
          value={open ? query : current} placeholder={open ? "Type to search" : undefined}
          onFocus={show} onClick={() => { if (!open) show(); }} onBlur={() => setOpen(false)} onKeyDown={keys}
          onChange={(event) => { setQuery(event.target.value); setActive(0); setOpen(true); }} />
        {open && (
          // Pressing inside the list must not take the focus away and close it.
          <div className="options" onMouseDown={(event) => event.preventDefault()}>
            <ul id={`${id}-list`} role="listbox" aria-label={label} ref={list}>
              {found.map((option, i) => [
                option.group !== found[i - 1]?.group && (
                  <li key={`group-${option.group}`} role="presentation" className="group">{option.group}</li>
                ),
                <li key={option.value} id={`${id}-${i}`} role="option" aria-selected={option.value === value}
                  className={i === active ? "active" : undefined} onMouseMove={() => setActive(i)} onClick={() => pick(option)}>
                  {option.label}
                </li>,
              ])}
            </ul>
            <p className="quiet" role="status">
              {found.length === 0 ? `Nothing matches “${query.trim()}”.` : `${found.length} of ${options.length}`}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
