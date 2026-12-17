import { HTTP_METHODS, type HttpMethod } from "../../types/request";

interface Props {
  value: HttpMethod;
  onChange: (method: HttpMethod) => void;
}

/** Native select: accessible, keyboard friendly and costs nothing to render. */
export function MethodSelect({ value, onChange }: Props) {
  return (
    <select
      aria-label="HTTP method"
      value={value}
      onChange={(e) => onChange(e.target.value as HttpMethod)}
      className={`method-${value} h-full w-[104px] shrink-0 cursor-pointer border-r border-line bg-transparent pl-3 pr-1 font-mono text-[12px] font-semibold outline-none`}
    >
      {HTTP_METHODS.map((m) => (
        <option key={m} value={m} className={`method-${m} bg-surface font-semibold`}>
          {m}
        </option>
      ))}
    </select>
  );
}
