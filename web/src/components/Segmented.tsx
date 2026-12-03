import styles from './Segmented.module.css';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  name: string;
  options: Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  size?: 'normal' | 'large';
  ariaLabel?: string;
  ariaLabelledBy?: string;
  disabled?: boolean;
};

// Grupo de opções exclusivas. Radios nativos: as setas navegam, o leitor de tela anuncia o grupo.
export function Segmented<T extends string>({
  name,
  options,
  value,
  onChange,
  size = 'normal',
  ariaLabel,
  ariaLabelledBy,
  disabled,
}: Props<T>) {
  return (
    <div
      className={`${styles.group} ${size === 'large' ? styles.large : ''}`}
      role="radiogroup"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
    >
      {options.map((o) => (
        <label key={o.value} className={styles.option}>
          <input
            type="radio"
            className={styles.input}
            name={name}
            value={o.value}
            checked={value === o.value}
            disabled={disabled}
            onChange={() => {
              onChange(o.value);
            }}
          />
          <span className={styles.face}>{o.label}</span>
        </label>
      ))}
    </div>
  );
}
