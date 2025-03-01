import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap text-xs font-medium transition-colors disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0 outline-none focus-visible:border-ring border-2 border-border uppercase disabled:cursor-not-allowed cursor-pointer select-none",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:brightness-110 active:translate-y-1 pixel-borders",
        destructive:
          "bg-destructive text-destructive-foreground hover:brightness-110 active:translate-y-1 pixel-borders border-destructive",
        outline:
          "border-2 border-border bg-card hover:bg-accent hover:text-accent-foreground active:translate-y-1 pixel-borders",
        secondary:
          "bg-secondary text-secondary-foreground hover:brightness-110 active:translate-y-1 pixel-borders",
        ghost: "border-0 hover:bg-accent hover:text-accent-foreground",
        link: "text-primary border-0 hover:underline hover:border-0",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 px-3",
        lg: "h-10 px-6",
        icon: "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
)

function Button({
  className,
  variant,
  size,
  asChild = false,
  isLoading = false,
  children,
  disabled,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    isLoading?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  if (size === "icon" && isLoading) {
    return (
      <Comp
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        disabled={disabled || isLoading}
        {...props}
      >
        <Loader2 className="animate-pulse" />
      </Comp>
    )
  }

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? (
        <Loader2
          className={cn("animate-pulse", size === "lg" ? "size-5" : "size-4")}
          aria-hidden="true"
        />
      ) : (
        children
      )}
    </Comp>
  )
}

Button.displayName = "Button"

export { Button, buttonVariants }
