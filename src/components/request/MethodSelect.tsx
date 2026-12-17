import { ChevronDown } from "lucide-react";
import { HTTP_METHODS, type HttpMethod } from "../../types/request";

interface Props {
  value: HttpMethod;
  onChange: (method: HttpMethod) => void;
}

/** Native select: accessible, keyboard friendly and costs nothing to render. */
export function MethodSelect({ value, onChange }: Props) {
  return (
    <div className="relative flex shrink-0 items-center border-r border-line-strong">
      <select
        aria-label="HTTP method"
        value={value}
        onChange={(e) => onChange(e.target.value as HttpMethod)}
        className={`method-${value} h-full w-[124px] cursor-pointer appearance-none bg-transparent pl-3.5 pr-8 text-[13.5px] font-semibold outline-none`}
      >
        {HTTP_METHODS.map((m) => (
          <option key={m} value={m} className={`method-${m} bg-surface font-semibold`}>
            {m}
          </option>
        ))}
      </select>
      <ChevronDown size={15} className="pointer-events-none absolute right-3 text-muted" />
    </div>
  );
}
