"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { EXPO } from "./MotionPrimitives";

interface StartupIntroProps {
  onDone?: () => void;
}

export function StartupIntro({ onDone }: StartupIntroProps) {
  const reduce = useReducedMotion();
  const [visible, setVisible] = React.useState(true);

  React.useEffect(() => {
    const duration = reduce ? 80 : 980;
    const timer = window.setTimeout(() => {
      setVisible(false);
    }, duration);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
        setVisible(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [reduce]);

  return (
    <AnimatePresence onExitComplete={onDone}>
      {visible && (
        <motion.div
          role="status"
          aria-label="Sachet"
          onClick={() => setVisible(false)}
          initial={{ clipPath: "inset(0% 0% 0% 0%)" }}
          exit={{
            clipPath: "inset(0% 0% 100% 0%)",
            transition: { duration: 0.56, ease: EXPO },
          }}
          className="fixed inset-0 z-50 flex cursor-pointer items-center justify-center bg-[var(--sb-bg)] select-none"
        >
          <motion.div
            exit={{
              y: -24,
              opacity: 0,
              transition: { duration: 0.35, ease: EXPO },
            }}
            className="flex items-center gap-3.5"
          >
            {/* Bare S mark — no wrapper box, no rings */}
            <motion.div
              initial={{ clipPath: "inset(100% 0% 0% 0%)", y: 10 }}
              animate={{ clipPath: "inset(0% 0% 0% 0%)", y: 0 }}
              transition={{ duration: 0.48, ease: EXPO }}
              className="size-11 flex-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/sachet-logo.png"
                alt="Sachet"
                className="size-full object-contain brightness-0 opacity-90 [.sb[data-theme=dark]_&]:brightness-100 [.sb[data-theme=dark]_&]:opacity-95"
              />
            </motion.div>

            {/* Clean horizontal wordmark wipe */}
            <motion.div
              initial={{ clipPath: "inset(0% 100% 0% 0%)", x: -8, opacity: 0 }}
              animate={{ clipPath: "inset(0% 0% 0% 0%)", x: 0, opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.22, ease: EXPO }}
              className="overflow-hidden pr-1"
            >
              <span className="block text-[32px] font-semibold leading-none tracking-[-0.035em] text-[var(--sb-text)]">
                Sachet
              </span>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
