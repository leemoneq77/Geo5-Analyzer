import { Toaster as Sonner, type ToasterProps } from "sonner"

/** Wersja shadcn bez next-themes — motyw przekazujemy z magazynu aplikacji. */
const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      className="toaster group"
      style={{ "--normal-bg": "var(--popover)", "--normal-text": "var(--popover-foreground)", "--normal-border": "var(--border)" } as React.CSSProperties}
      {...props}
    />
  )
}

export { Toaster }
