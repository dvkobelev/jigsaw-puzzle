import settingsStyles from "./settings-dialog.module.css";

export function RangeSetting({
  id,
  label,
  value,
  max,
  min = 0,
  step = 1,
  unit,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  min?: number;
  step?: number;
  unit: string;
  onChange: (value: number) => void;
  hint?: string;
}) {
  const display = value || unit === "%" ? value + unit : "Выкл.";
  return (
    <div className={settingsStyles.touchSetting}>
      <label htmlFor={id}>
        {label}
        <output htmlFor={id}>{display}</output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={display}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && <small>{hint}</small>}
    </div>
  );
}
