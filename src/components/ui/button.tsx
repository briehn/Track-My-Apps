import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const edged = "border-input bg-card text-card-foreground hover:bg-muted aria-expanded:bg-muted";

const buttonVariants = cva(
  "group/button inline-flex max-w-full items-center justify-center gap-2 rounded-md border px-3 py-1.5 text-center text-sm leading-[1.125rem] font-[650] underline-offset-4 select-none pointer-coarse:min-h-11 active:outline-2 active:outline-offset-2 active:outline-ring disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:no-underline aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground hover:underline",
        outline: edged,
        secondary: edged,
        ghost: "border-transparent hover:bg-muted aria-expanded:bg-muted",
        destructive: "border-transparent bg-destructive text-primary-foreground hover:underline",
        link: "border-transparent text-accent-foreground underline hover:bg-muted",
      },
      size: {
        default: "min-h-9",
        xs: "min-h-6 gap-1 px-2 py-0.5 text-[0.8125rem]",
        sm: "min-h-8 gap-1.5 px-2.5",
        lg: "min-h-10 px-4",
        icon: "size-9 shrink-0 p-0 pointer-coarse:w-11",
        "icon-xs": "size-6 shrink-0 p-0 pointer-coarse:w-11",
        "icon-sm": "size-8 shrink-0 p-0 pointer-coarse:w-11",
        "icon-lg": "size-10 shrink-0 p-0 pointer-coarse:w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  const classes = buttonVariants({ variant, size });
  return (
    <ButtonPrimitive
      data-slot="button"
      className={typeof className === "function"
        ? (state) => cn(classes, className(state))
        : cn(classes, className)}
      {...props}
    />
  );
}

export { Button, buttonVariants };
