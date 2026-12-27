import type { SelectHTMLAttributes } from "react";

type ProfileSelectProps = Readonly<
  SelectHTMLAttributes<HTMLSelectElement>
>;

export function ProfileSelect({ className, ...props }: ProfileSelectProps) {
  return (
    <select
      className={["folio-field mt-1", className].filter(Boolean).join(" ")}
      {...props}
    />
  );
}
