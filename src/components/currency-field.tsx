import { currencies } from "@/lib/money";
import { SelectField } from "./form";

export function CurrencyField({ label = "Currency", name = "currency", defaultValue, onChange }: { label?: string; name?: string; defaultValue: string; onChange?: (value: string) => void }) {
  const option = ({ code, name }: { code: string; name: string }) => <option key={code} value={code}>{name}</option>;
  return (
    <SelectField label={label} name={name} defaultValue={defaultValue} onChange={onChange}>
      {currencies.common.map(option)}
      <optgroup label="More currencies">{currencies.others.map(option)}</optgroup>
    </SelectField>
  );
}
