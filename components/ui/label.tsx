import * as React from "react"
import * as LabelPrimitive from "@radix-ui/react-label"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"
import { toSentenceCase } from "@/lib/to-sentence-case"

const labelVariants = cva(
  "text-sm font-medium leading-normal text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
)

function RequiredMark({ className }: { className?: string }) {
  return (
    <span className={cn("text-destructive", className)} aria-hidden="true">
      *
    </span>
  )
}

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> &
    VariantProps<typeof labelVariants> & {
      required?: boolean
      /** Show the text as written, e.g. "PO Number", instead of sentence case. */
      keepCase?: boolean
    }
>(({ className, required, keepCase, children, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(labelVariants(), className)}
    {...props}
  >
    {typeof children === "string" && !keepCase ? toSentenceCase(children) : children}
    {required ? <RequiredMark className="ml-0.5" /> : null}
  </LabelPrimitive.Root>
))
Label.displayName = LabelPrimitive.Root.displayName

export { Label, RequiredMark }