import { currencies } from "@/lib/money";
import { SelectField } from "./form";

export function CurrencyField({ label = "Currency", name = "currency", defaultValue }: { label?: string; name?: string; defaultValue: string }) {
  const option = ({ code, name }: { code: string; name: string }) => <option key={code} value={code}>{name}</option>;
  return (
    <SelectField label={label} name={name} defaultValue={defaultValue}>
      {currencies.common.map(option)}
      <optgroup label="More currencies">{currencies.others.map(option)}</optgroup>
    </SelectField>
  );
}
