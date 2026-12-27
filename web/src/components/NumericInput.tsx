"use client";

import React, { useState } from "react";
import { checkNumericInputCandidate } from "@/lib/validation";

interface NumericInputProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "type" | "value" | "onChange" | "min" | "max"
  > {
  value: string;
  onValueChange: (next: string) => void;
  min: number;
  max: number;
  externalError?: string | null;
}

export function NumericInput({
  value,
  onValueChange,
  min,
  max,
  externalError,
  className = "",
  onKeyDown,
  onPaste,
  onWheel,
  onBlur,
  ...rest
}: NumericInputProps) {
  const [rangeRejection, setRangeRejection] = useState<string | null>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "e" || e.key === "E" || e.key === "+") {
      e.preventDefault();
      return;
    }
    if (e.key === "-" && min >= 0) {
      e.preventDefault();
      setRangeRejection(`Minimum is ${min}`);
      return;
    }
    onKeyDown?.(e);
  };

  const applyCandidate = (candidate: string) => {
    const check = checkNumericInputCandidate(candidate, min, max);
    if (!check.allowed) {
      setRangeRejection(check.message);
      return;
    }
    setRangeRejection(null);
    onValueChange(candidate);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    applyCandidate(e.target.value);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    const input = e.currentTarget;
    const start = input.selectionStart ?? value.length;
    const end = input.selectionEnd ?? value.length;
    const nextCandidate = value.slice(0, start) + pasted + value.slice(end);
    const check = checkNumericInputCandidate(nextCandidate, min, max);
    if (!check.allowed) {
      e.preventDefault();
      setRangeRejection(check.message);
      return;
    }
    onPaste?.(e);
  };

  const handleWheel = (e: React.WheelEvent<HTMLInputElement>) => {
    e.currentTarget.blur();
    onWheel?.(e);
  };

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    setRangeRejection(null);
    onBlur?.(e);
  };

  const displayError = rangeRejection ?? externalError ?? null;

  return (
    <div className="space-y-1">
      <input
        {...rest}
        type="text"
        inputMode="decimal"
        value={value}
        onKeyDown={handleKeyDown}
        onChange={handleChange}
        onPaste={handlePaste}
        onWheel={handleWheel}
        onBlur={handleBlur}
        aria-invalid={Boolean(displayError)}
        className={className}
      />
      {displayError && (
        <p className="text-xs font-medium text-[#991B1B]" role="alert">
          {displayError}
        </p>
      )}
    </div>
  );
}
