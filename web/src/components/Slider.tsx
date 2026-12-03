import type { CSSProperties } from 'react';
import styles from './Slider.module.css';

type Props = {
  id: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  valueText: string;
  describedBy?: string;
  disabled?: boolean;
};

// A parte preenchida é um elemento próprio (sem degradê): o input fica por cima, transparente.
export function Slider({
  id,
  min,
  max,
  step,
  value,
  onChange,
  valueText,
  describedBy,
  disabled,
}: Props) {
  const ratio = max > min ? (Math.min(max, Math.max(min, value)) - min) / (max - min) : 0;
  return (
    <div className={styles.wrap} style={{ '--ratio': ratio } as CSSProperties}>
      <span className={styles.track} aria-hidden="true">
        <span className={styles.fill} />
      </span>
      <input
        id={id}
        className={styles.input}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-valuetext={valueText}
        aria-describedby={describedBy}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
      />
    </div>
  );
}
