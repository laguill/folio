import { motion, useReducedMotion } from "motion/react";
import { memo, useId } from "react";

// Adapted from Aceternity UI's Background Beams component. The original paths
// are intentionally kept as SVG data; only the styling hooks and deterministic
// timing differ so the animation never touches the writing canvas.
const PATHS = [
  "M-380 -189C-380 -189 -312 216 152 343C616 470 684 875 684 875",
  "M-352 -221C-352 -221 -284 184 180 311C644 438 712 843 712 843",
  "M-317 -261C-317 -261 -249 144 215 271C679 398 747 803 747 803",
  "M-275 -309C-275 -309 -207 96 257 223C721 350 789 755 789 755",
  "M-226 -365C-226 -365 -158 40 306 167C770 294 838 699 838 699",
  "M-170 -429C-170 -429 -102 -24 362 103C826 230 894 635 894 635",
  "M-107 -501C-107 -501 -39 -96 425 31C889 158 957 563 957 563",
  "M-37 -581C-37 -581 31 -176 495 -49C959 78 1027 483 1027 483",
  "M41 -669C41 -669 109 -244 573 -127C1037 -10 1105 407 1105 407",
  "M-282 -301C-282 -301 -214 104 250 231C714 358 782 763 782 763",
  "M-198 -397C-198 -397 -130 8 334 135C798 262 866 667 866 667",
  "M-100 -509C-100 -509 -32 -104 432 23C896 150 964 555 964 555",
];

const STATIC_PATH = PATHS.join(" ");

export const BackgroundBeams = memo(function BackgroundBeams() {
  const reducedMotion = useReducedMotion();
  const id = useId().replace(/:/g, "");
  const baseId = `folio-beams-base-${id}`;

  return (
    <div className="beams" aria-hidden="true">
      <svg
        className="beams__svg"
        viewBox="0 0 696 316"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <title>Decorative background beams</title>
        <path d={STATIC_PATH} stroke={`url(#${baseId})`} strokeWidth="0.6" />
        {!reducedMotion &&
          PATHS.map((path, index) => (
            <motion.path
              key={path}
              d={path}
              stroke={`url(#folio-beams-gradient-${id}-${index})`}
              strokeOpacity="0.55"
              strokeWidth="0.7"
              initial={{ pathLength: 0, opacity: 0 }}
              animate={{ pathLength: 1, opacity: [0, 0.8, 0] }}
              transition={{
                duration: 10 + (index % 6),
                delay: (index % 5) * 0.7,
                ease: "easeInOut",
                repeat: Number.POSITIVE_INFINITY,
              }}
            />
          ))}
        <defs>
          <radialGradient
            id={baseId}
            cx="0"
            cy="0"
            r="1"
            gradientUnits="userSpaceOnUse"
            gradientTransform="translate(352 34) rotate(90) scale(555 1560.62)"
          >
            <stop offset="0.066" stopColor="#c4b5fd" stopOpacity="0.28" />
            <stop offset="0.45" stopColor="#8b5cf6" stopOpacity="0.08" />
            <stop offset="1" stopColor="#ffffff" stopOpacity="0" />
          </radialGradient>
          {PATHS.map((path, index) => (
            <linearGradient
              id={`folio-beams-gradient-${id}-${index}`}
              key={path}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop stopColor="#67e8f9" stopOpacity="0" />
              <stop stopColor="#67e8f9" />
              <stop offset="0.45" stopColor="#a78bfa" />
              <stop offset="1" stopColor="#f0abfc" stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
      </svg>
    </div>
  );
});
