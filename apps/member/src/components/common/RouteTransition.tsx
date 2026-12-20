import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

export function RouteTransition({ children }: { children: ReactNode }) {
  const prefersReduced = useReducedMotion();

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0.94, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: prefersReduced ? 0 : 0.14, ease: "easeOut" }}
      className="flex flex-col gap-5 w-full"
    >
      {children}
    </motion.div>
  );
}
