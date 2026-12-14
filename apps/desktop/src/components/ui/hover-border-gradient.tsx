import { motion, useReducedMotion } from "motion/react";
import { type ButtonHTMLAttributes, useEffect, useState } from "react";

// Adapted from Aceternity UI's Hover Border Gradient component. The public
// behaviour and radial gradients come from the original; Folio supplies the
// CSS classes so the app does not need Tailwind's global preflight.
type Direction = "TOP" | "LEFT" | "BOTTOM" | "RIGHT";

type HoverBorderGradientProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  containerClassName?: string;
  duration?: number;
  clockwise?: boolean;
};

const DIRECTIONS: Direction[] = ["TOP", "LEFT", "BOTTOM", "RIGHT"];

const MOVING_MAP: Record<Direction, string> = {
  TOP: "radial-gradient(20.7% 50% at 50% 0%, #ffffff 0%, rgba(255,255,255,0) 100%)",
  LEFT: "radial-gradient(16.6% 43.1% at 0% 50%, #ffffff 0%, rgba(255,255,255,0) 100%)",
  BOTTOM: "radial-gradient(20.7% 50% at 50% 100%, #ffffff 0%, rgba(255,255,255,0) 100%)",
  RIGHT: "radial-gradient(16.2% 41.2% at 100% 50%, #ffffff 0%, rgba(255,255,255,0) 100%)",
};

const HIGHLIGHT = "radial-gradient(75% 181% at 50% 50%, #8b5cf6 0%, rgba(255,255,255,0) 100%)";

export function HoverBorderGradient({
  children,
  className = "",
  containerClassName = "",
  duration = 1,
  clockwise = true,
  type = "button",
  onMouseEnter,
  onMouseLeave,
  ...props
}: HoverBorderGradientProps) {
  const [hovered, setHovered] = useState(false);
  const [direction, setDirection] = useState<Direction>("TOP");
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (hovered || reducedMotion) return;
    const interval = window.setInterval(() => {
      setDirection((current) => {
        const index = DIRECTIONS.indexOf(current);
        const next = (index + (clockwise ? -1 : 1) + DIRECTIONS.length) % DIRECTIONS.length;
        return DIRECTIONS[next];
      });
    }, duration * 1000);
    return () => window.clearInterval(interval);
  }, [clockwise, duration, hovered, reducedMotion]);

  return (
    <button
      type={type}
      className={`hover-border ${containerClassName}`.trim()}
      onMouseEnter={(event) => {
        setHovered(true);
        onMouseEnter?.(event);
      }}
      onMouseLeave={(event) => {
        setHovered(false);
        onMouseLeave?.(event);
      }}
      {...props}
    >
      <span className={`hover-border__content ${className}`.trim()}>{children}</span>
      <motion.span
        className="hover-border__glow"
        initial={false}
        animate={{
          background: hovered ? [MOVING_MAP[direction], HIGHLIGHT] : MOVING_MAP[direction],
        }}
        transition={{ ease: "linear", duration: reducedMotion ? 0 : duration }}
      />
      <span className="hover-border__back" />
    </button>
  );
}
