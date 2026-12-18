import { type ButtonHTMLAttributes, useState } from "react";

// Adapted from Aceternity UI's Hover Border Gradient component. Folio supplies
// the CSS classes so the app does not need Tailwind's global preflight. The
// border is static until hover: a permanent timer and JS animation cost frames
// while the pen is on the page.
type HoverBorderGradientProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  containerClassName?: string;
  duration?: number;
  clockwise?: boolean;
};

const TOP_GLOW = "radial-gradient(20.7% 50% at 50% 0%, #ffffff 0%, rgba(255,255,255,0) 100%)";
const HIGHLIGHT = "radial-gradient(75% 181% at 50% 50%, #8b5cf6 0%, rgba(255,255,255,0) 100%)";

export function HoverBorderGradient({
  children,
  className = "",
  containerClassName = "",
  duration: _duration = 1,
  clockwise: _clockwise = true,
  type = "button",
  onMouseEnter,
  onMouseLeave,
  ...props
}: HoverBorderGradientProps) {
  const [hovered, setHovered] = useState(false);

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
      <span className="hover-border__glow" style={{ background: hovered ? HIGHLIGHT : TOP_GLOW }} />
      <span className="hover-border__back" />
    </button>
  );
}
