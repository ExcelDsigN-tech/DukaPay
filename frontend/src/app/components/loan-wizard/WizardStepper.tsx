"use client";

import { useRef } from "react";
import type { KeyboardEvent } from "react";
import { Check } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface WizardStep {
  id: number;
  label: string;
  description: string;
}

interface WizardStepperProps {
  steps: WizardStep[];
  currentStep: number;
  onStepSelect?: (stepId: number) => void;
}

export function WizardStepper({ steps, currentStep, onStepSelect }: WizardStepperProps) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const isReachable = (step: WizardStep) => step.id <= currentStep;

  const focusReachableStepAt = (index: number) => {
    const step = steps[index];
    if (!step || !isReachable(step)) return;
    buttonRefs.current[index]?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      focusReachableStepAt(index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      focusReachableStepAt(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusReachableStepAt(0);
    } else if (event.key === "End") {
      event.preventDefault();
      const lastReachableIndex = steps.reduce(
        (lastIndex, step, i) => (isReachable(step) ? i : lastIndex),
        index,
      );
      focusReachableStepAt(lastReachableIndex);
    }
  };

  return (
    <nav aria-label="Loan application progress" className="w-full">
      <ol className="flex items-center gap-3">
        {steps.map((step, index) => {
          const isCompleted = step.id < currentStep;
          const isCurrent = step.id === currentStep;
          const isLast = index === steps.length - 1;
          const reachable = isReachable(step);

          return (
            <li key={step.id} className={cn("flex items-center gap-3", !isLast && "flex-1")}>
              <div className="flex min-w-0 items-center gap-2">
                <button
                  ref={(el) => {
                    buttonRefs.current[index] = el;
                  }}
                  type="button"
                  disabled={!reachable}
                  tabIndex={isCurrent ? 0 : -1}
                  aria-current={isCurrent ? "step" : undefined}
                  aria-label={`Step ${step.id}: ${step.label}`}
                  onClick={() => reachable && onStepSelect?.(step.id)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium tabular-nums transition-colors",
                    "focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-focus-ring",
                    !reachable && "cursor-not-allowed",
                    isCompleted && "border-fg bg-fg text-surface",
                    isCurrent && "border-fg text-fg",
                    !isCompleted && !isCurrent && "border-line text-fg-muted",
                  )}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step.id}
                </button>
                <span
                  className={cn(
                    "hidden truncate text-sm sm:block",
                    isCurrent ? "font-medium text-fg" : "text-fg-muted",
                  )}
                >
                  {step.label}
                </span>
              </div>

              {!isLast && <div aria-hidden="true" className="h-px flex-1 bg-line" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
