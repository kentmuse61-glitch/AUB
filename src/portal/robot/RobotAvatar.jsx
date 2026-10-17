import { useId } from "react";

/** Original AAUB robot artwork. Decorative; the adjacent label names the assistant. */
export default function RobotAvatar({
  size = 64,
  speaking = false,
  className = "",
}) {
  const id = useId().replaceAll(":", "");
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={`aub-robot ${speaking ? "aub-robot-speaking" : ""} ${className}`}
    >
      <defs>
        <linearGradient
          id={`shell-${id}`}
          x1="27"
          y1="22"
          x2="94"
          y2="101"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#F8E7A1" />
          <stop offset=".5" stopColor="#D4AF37" />
          <stop offset="1" stopColor="#98711C" />
        </linearGradient>
        <linearGradient
          id={`face-${id}`}
          x1="30"
          y1="35"
          x2="89"
          y2="88"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#133E66" />
          <stop offset="1" stopColor="#061A2D" />
        </linearGradient>
        <radialGradient id={`halo-${id}`}>
          <stop stopColor="#D4AF37" stopOpacity=".18" />
          <stop offset="1" stopColor="#D4AF37" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="60" cy="63" r="58" fill={`url(#halo-${id})`} />
      <g className="aub-robot-body">
        <path
          d="M60 25V15"
          stroke="#D4AF37"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="60" cy="12" r="5" fill="#D4AF37" />
        <circle cx="60" cy="12" r="2" fill="#FFF7D8" />
        <rect x="16" y="48" width="10" height="27" rx="5" fill="#B79331" />
        <rect x="94" y="48" width="10" height="27" rx="5" fill="#B79331" />
        <rect
          x="23"
          y="27"
          width="74"
          height="65"
          rx="25"
          fill={`url(#shell-${id})`}
        />
        <path
          d="M35 34c9-6 40-6 50 0"
          stroke="#FFF1B5"
          strokeWidth="2"
          strokeLinecap="round"
          opacity=".7"
        />
        <rect
          x="30"
          y="35"
          width="60"
          height="48"
          rx="19"
          fill={`url(#face-${id})`}
        />
        <g className="aub-robot-eyes">
          <rect x="41" y="49" width="10" height="15" rx="5" fill="#DFFAFF" />
          <rect x="69" y="49" width="10" height="15" rx="5" fill="#DFFAFF" />
          <rect x="44" y="50" width="3" height="5" rx="1.5" fill="white" />
          <rect x="72" y="50" width="3" height="5" rx="1.5" fill="white" />
        </g>
        <path
          className="aub-robot-smile"
          d="M52 72c4 4 12 4 16 0"
          stroke="#D4AF37"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M44 96h32c6 0 10 4 10 10v3H34v-3c0-6 4-10 10-10Z"
          fill="#0B2A4A"
          stroke="#D4AF37"
          strokeWidth="1.5"
        />
        <path
          d="m55 105 5-7 5 7m-8-3h6"
          stroke="#D4AF37"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}
