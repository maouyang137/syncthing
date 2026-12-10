import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"
import { Loader2Icon } from "lucide-react"

/* 按原型 .btn 对齐：圆角 sm、内边距 16、图标间距 8；图标跟随字号（原型的 .od-icon 默认 1em）；次要按钮 = 白底描边，幽灵按钮 = 次级文字色 */
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-sm border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-[1em]",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        outline:
          "border-border bg-surface text-foreground hover:border-foreground-2 hover:bg-surface-3 aria-expanded:border-border aria-expanded:bg-surface-3 aria-expanded:text-foreground",
        secondary:
          "border-border bg-surface text-foreground hover:border-foreground-2 hover:bg-surface-3 aria-expanded:border-border aria-expanded:bg-surface-3 aria-expanded:text-foreground",
        ghost:
          "text-foreground-2 hover:bg-surface-3 hover:text-foreground aria-expanded:bg-surface-3 aria-expanded:text-foreground",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        danger:
          "border-destructive bg-destructive text-white hover:brightness-92 focus-visible:border-destructive/60 focus-visible:ring-destructive/30",
        "danger-outline":
          "border-destructive bg-surface text-destructive hover:bg-destructive-soft focus-visible:border-destructive/60 focus-visible:ring-destructive/20",
        link: "text-accent-foreground underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-9 gap-2 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-sm px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-2 rounded-sm px-3 text-[13px] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        lg: "h-10 gap-2 px-5",
        icon: "size-9 rounded-sm",
        "icon-xs": "size-6 rounded-sm [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 rounded-sm",
        "icon-lg": "size-10 rounded-sm",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /** 加载中：替换前置图标为转圈，同时保留按钮文字 */
    loading?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      data-loading={loading || undefined}
      className={cn(
        buttonVariants({ variant, size }),
        loading && "opacity-100 data-[loading=true]:disabled:opacity-100 [&>svg:nth-of-type(2)]:hidden",
        className
      )}
      {...props}
    >
      {/* asChild 时 children 必须原样传给 Slot：旁边多一个加载图标就不是「单个子元素」了 */}
      {asChild ? (
        children
      ) : (
        <>
          {loading && (
            <Loader2Icon
              data-slot="button-spinner"
              aria-hidden="true"
              className={cn("size-[1em] animate-spin", {
                "text-primary-foreground": variant === "default" || variant === "danger",
                "text-destructive": variant === "danger-outline" || variant === "destructive",
                "text-foreground-2": variant === "ghost",
                "text-accent-foreground": variant === "link",
                "text-foreground": variant === "outline" || variant === "secondary",
              })}
            />
          )}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants }
