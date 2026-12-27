import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex min-h-6 w-fit max-w-full items-center justify-center gap-1 rounded-md border border-transparent px-2 py-0.5 text-[0.8125rem] leading-[1.125rem] font-medium aria-invalid:border-destructive [&>svg]:pointer-events-none [&>svg]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground",
        secondary: "bg-secondary text-secondary-foreground",
        destructive: "bg-muted text-destructive",
        neutral: "bg-muted text-muted-foreground",
        info: "bg-muted text-reminder",
        warning: "bg-muted text-deadline",
        success: "bg-muted text-success",
        danger: "bg-muted text-destructive",
        outline: "border-border text-foreground",
        ghost: "hover:bg-muted",
        link: "text-accent-foreground underline underline-offset-4",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
