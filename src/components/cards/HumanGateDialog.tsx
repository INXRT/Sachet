"use client";

import * as React from "react";
import { ShieldAlert, ShieldCheck } from "lucide-react";

import { Segmented } from "@/components/motion/MotionPrimitives";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { formatActionLabel } from "@/lib/formatters";
import type { OperatorCard } from "@/lib/types";

interface HumanGateDialogProps {
  card: OperatorCard | null;
  open: boolean;
  initialDecision: "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION";
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: {
    decision: "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION";
    user_id: string;
    rationale: string;
  }) => Promise<boolean>;
}

export function HumanGateDialog({
  card,
  open,
  initialDecision,
  isSubmitting,
  onOpenChange,
  onSubmit,
}: HumanGateDialogProps) {
  const [decision, setDecision] = React.useState<
    "APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION"
  >(initialDecision);
  const [userId, setUserId] = React.useState("ENG-D.VERMA");
  const [rationale, setRationale] = React.useState("");
  const [validationError, setValidationError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setDecision(initialDecision);
      setValidationError(null);
      setRationale(
        initialDecision === "APPROVE_HOLD" && card
          ? `Verified ${card.vehicle_code}: ${formatActionLabel(card.recommended_action)}.`
          : ""
      );
    }
  }, [open, initialDecision, card]);

  if (!card) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = userId.trim();
    const trimmedRationale = rationale.trim();
    if (trimmedUser.length < 2) {
      setValidationError("Enter certified Safety Engineer ID (min 2 chars).");
      return;
    }
    if (trimmedRationale.length < 8) {
      setValidationError("Enter operational rationale (minimum 8 chars).");
      return;
    }
    setValidationError(null);
    const ok = await onSubmit({
      decision,
      user_id: trimmedUser,
      rationale: trimmedRationale,
    });
    if (ok) {
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-3xl border-0 p-6 sb-float sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-bold">
            Human Safety Gate Sign-Off
          </DialogTitle>
          <DialogDescription>
            {card.vehicle_code} · {formatActionLabel(card.recommended_action)}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <FieldGroup>
            <Field>
              <FieldLabel>Authorization Decision</FieldLabel>
              <Segmented<"APPROVE_HOLD" | "OVERRIDE_WITH_JUSTIFICATION">
                label="Decision"
                items={[
                  { id: "APPROVE_HOLD", label: "Approve Hold" },
                  {
                    id: "OVERRIDE_WITH_JUSTIFICATION",
                    label: "Override Release",
                  },
                ]}
                value={decision}
                onChange={(next) => {
                  setDecision(next);
                  setValidationError(null);
                  if (next === "OVERRIDE_WITH_JUSTIFICATION") {
                    setRationale("");
                  } else {
                    setRationale(
                      `Verified ${card.vehicle_code}: ${formatActionLabel(card.recommended_action)}.`
                    );
                  }
                }}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="operator-user-id">Safety Engineer ID</FieldLabel>
              <Input
                id="operator-user-id"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="rounded-xl font-mono text-xs"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="operator-rationale">Rationale</FieldLabel>
              <Textarea
                id="operator-rationale"
                rows={3}
                value={rationale}
                onChange={(e) => setRationale(e.target.value)}
                placeholder="Enter sign-off reason..."
                className="rounded-xl text-xs"
              />
            </Field>
          </FieldGroup>

          {validationError && <FieldError>{validationError}</FieldError>}

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="rounded-full"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting}
              variant={decision === "APPROVE_HOLD" ? "default" : "destructive"}
              className="rounded-full"
            >
              {isSubmitting ? (
                <Spinner className="size-4" />
              ) : decision === "APPROVE_HOLD" ? (
                <ShieldCheck className="size-4" />
              ) : (
                <ShieldAlert className="size-4" />
              )}
              <span>
                {decision === "APPROVE_HOLD"
                  ? "Authorize Hold & Log"
                  : "Commit Override & Log"}
              </span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
