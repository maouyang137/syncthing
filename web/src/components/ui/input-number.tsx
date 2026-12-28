import * as React from "react"
import { Minus, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "cn"

type InputNumberProps = Omit<React.ComponentProps<"input">, "type" | "value" | "onChange" | "min" | "max" | "step"> & {
  value: string | number
  onValueChange: (value: string) => void
  min?: number
  max?: number
  step?: number
}

function InputNumber({
  className,
  value,
  onValueChange,
  min,
  max,
  step = 1,
  disabled,
  "aria-label": ariaLabel,
  ...props
}: InputNumberProps) {
  const numericValue = Number(value)
  const canDecrease = min === undefined || !Number.isFinite(numericValue) || numericValue > min
  const canIncrease = max === undefined || !Number.isFinite(numericValue) || numericValue < max

  const adjust = (direction: -1 | 1) => {
    const base = Number.isFinite(numericValue) ? numericValue : min ?? 0
    const next = base + direction * step
    const bounded = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next))
    onValueChange(String(bounded))
  }

  return (
    <div data-slot="input-number" className="relative w-full min-w-0">
      <Input
        {...props}
        type="number"
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        value={value}
        aria-label={ariaLabel}
        onChange={(event) => onValueChange(event.target.value)}
        className={cn("input-number-control pr-14 tabular-nums", className)}
      />
      <div className="absolute inset-y-0 right-1 flex items-center gap-0.5">
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={ariaLabel ? `${ariaLabel}减小` : "减小数值"}
          title="减小"
          disabled={disabled || !canDecrease}
          onClick={() => adjust(-1)}
        >
          <Minus aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={ariaLabel ? `${ariaLabel}增大` : "增大数值"}
          title="增大"
          disabled={disabled || !canIncrease}
          onClick={() => adjust(1)}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

export { InputNumber }
