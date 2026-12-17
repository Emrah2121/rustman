import { Search } from "lucide-react";

export function PanelSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className="shrink-0 px-2 pb-2">
      <label className="flex h-7 items-center gap-1.5 rounded border border-line bg-bg px-2 focus-within:border-focus">
        <Search size={13} className="shrink-0 text-faint" />
        <input
          type="search"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
        />
      </label>
    </div>
  );
}
