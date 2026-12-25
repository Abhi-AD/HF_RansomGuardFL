import { useState } from "react";

type Props = {
  label: string;
  placeholder: string;
  /** The text searched for now; empty when nothing is. */
  value: string;
  onSearch: (text: string) => void;
};

/** A text box that searches when its button, or Enter, is pressed. */
export function SearchBox({ label, placeholder, value, onSearch }: Props) {
  const [draft, setDraft] = useState(value);
  return (
    <form className="search" role="search" onSubmit={(event) => { event.preventDefault(); onSearch(draft.trim()); }}>
      <label>
        <span>{label}</span>
        <input type="search" value={draft} placeholder={placeholder} maxLength={100}
          onChange={(event) => setDraft(event.target.value)} />
      </label>
      <button type="submit" className="primary">Search</button>
      {value && <button type="button" onClick={() => { setDraft(""); onSearch(""); }}>Clear</button>}
    </form>
  );
}
