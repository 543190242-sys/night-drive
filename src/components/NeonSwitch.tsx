"use client";

type Props = {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  "aria-label"?: string;
};

export function NeonSwitch({ checked, onCheckedChange, "aria-label": ariaLabel }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onCheckedChange(!checked)}
      className={[
        "relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full border px-[3px] transition-colors",
        checked
          ? "border-primary/50 bg-primary/20 shadow-[0_0_14px_hsl(190_100%_50%/0.2)]"
          : "border-glass-border bg-muted/30",
      ].join(" ")}
    >
      <span
        className={[
          "pointer-events-none block h-[22px] w-[22px] rounded-full shadow-md transition-transform duration-200 ease-out",
          checked ? "translate-x-[22px] bg-primary" : "translate-x-0 bg-muted-foreground/90",
        ].join(" ")}
      />
    </button>
  );
}
