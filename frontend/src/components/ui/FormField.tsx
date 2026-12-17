import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  icon?: ReactNode;
  hint?: string;
}

/**
 * Accessible form input with label, optional leading icon, and password visibility toggle.
 */
export function FormField({
  id,
  label,
  icon,
  hint,
  type = "text",
  className = "",
  ...rest
}: FormFieldProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === "password";
  const resolvedType = isPassword && showPassword ? "text" : type;

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-sm font-medium text-forest"
      >
        {label}
      </label>
      <div className="relative">
        {icon && (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-forest/55">
            {icon}
          </span>
        )}
        <input
          id={id}
          type={resolvedType}
          className={[
            "w-full rounded-xl border border-gold/50 bg-cream-100 py-2.5 text-sm text-forest placeholder:text-forest/45",
            "focus:border-forest focus:outline-none focus:ring-2 focus:ring-gold/50",
            icon ? "pl-10" : "pl-3.5",
            isPassword ? "pr-10" : "pr-3.5",
            className,
          ].join(" ")}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="absolute inset-y-0 right-2.5 flex items-center text-forest/60 hover:text-forest"
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        )}
      </div>
      {hint && <p className="text-xs text-forest/70">{hint}</p>}
    </div>
  );
}
