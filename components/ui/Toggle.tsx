"use client";

/** Flat pill switch from the reference: light track, dark knob when on. */
export function Toggle({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange?: (v: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onChange?.(!checked);
      }}
      className="relative h-8 w-[58px] shrink-0 rounded-full transition-colors duration-300 disabled:opacity-40"
      style={{ background: checked ? "rgb(255 255 255 / 0.95)" : "rgb(255 255 255 / 0.55)" }}
    >
      <span
        className="absolute top-1 size-6 rounded-full transition-all duration-500"
        style={{
          left: checked ? 30 : 4,
          transitionTimingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)",
          background: checked ? "#2a2a28" : "#ffffff",
          border: checked ? "none" : "1px solid rgb(0 0 0 / 0.08)",
        }}
      />
    </button>
  );
}
