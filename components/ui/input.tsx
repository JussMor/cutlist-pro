import { cn } from "@/lib/utils";
import * as React from "react";

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "flex h-10 w-full rounded-lg border border-[#3d3a38] bg-transparent px-2.5 text-[16px] text-[#e7e4df] outline-none placeholder:text-[#8f8a85] transition-colors focus-visible:border-[#ffb800] focus-visible:ring-1 focus-visible:ring-[#ffb800]/30 disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export { Input };
