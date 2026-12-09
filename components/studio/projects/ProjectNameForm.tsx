"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { isValidStudioTitle, normalizeStudioTitle } from "@/lib/studio/document";
import { cn } from "@/lib/utils";

import { primaryButton, secondaryButton, textField } from "./styles";

/**
 * One name field with submit / cancel. Used to create and to rename a project,
 * so both share the same rule: a project always has a real name.
 */
export function ProjectNameForm({
  label,
  initialName = "",
  placeholder,
  submitLabel,
  busyLabel,
  onSubmit,
  onCancel,
  testId,
  stacked = false,
}: {
  label: string;
  initialName?: string;
  placeholder?: string;
  submitLabel: string;
  busyLabel: string;
  /** Rejecting keeps the form open and shows the error message. */
  onSubmit: (name: string) => Promise<void>;
  onCancel: () => void;
  testId: string;
  /** Keep the buttons under the field at every width (narrow containers). */
  stacked?: boolean;
}) {
  const fieldId = useId();
  const hintId = `${fieldId}-hint`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(initialName);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const typed = normalizeStudioTitle(name);
  const valid = isValidStudioTitle(name);
  const rejected = typed !== "" && !valid;

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      // On success the parent closes this form (or navigates away).
      await onSubmit(typed);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar");
      setSubmitting(false);
      inputRef.current?.focus();
    }
  }

  return (
    <form
      onSubmit={submit}
      data-testid={`${testId}-form`}
      className={cn(
        "flex flex-col gap-3",
        !stacked && "sm:flex-row sm:items-start",
      )}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !submitting) {
          e.stopPropagation();
          onCancel();
        }
      }}
    >
      <div className="min-w-0 flex-1">
        <label
          htmlFor={fieldId}
          className="mb-1.5 block text-[13px] font-medium text-[#c4bfb9]"
        >
          {label}
        </label>
        <input
          ref={inputRef}
          id={fieldId}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={80}
          autoComplete="off"
          enterKeyHint="done"
          placeholder={placeholder}
          aria-invalid={rejected || undefined}
          aria-describedby={rejected || error ? hintId : undefined}
          data-testid={`${testId}-name`}
          className={textField}
        />
        <p
          id={hintId}
          role={error ? "alert" : undefined}
          className="mt-1.5 min-h-5 text-[13px] text-[#ffb800]"
        >
          {error ??
            (rejected
              ? `“${typed}” no es un nombre válido. Escribe el nombre real del proyecto.`
              : "")}
        </p>
      </div>
      <div
        className={cn(
          "grid grid-cols-2 gap-2",
          !stacked && "sm:mt-[26px] sm:flex",
        )}
      >
        <button
          type="submit"
          disabled={!valid || submitting}
          data-testid={`${testId}-submit`}
          className={primaryButton}
        >
          {submitting ? busyLabel : submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          data-testid={`${testId}-cancel`}
          className={secondaryButton}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}
