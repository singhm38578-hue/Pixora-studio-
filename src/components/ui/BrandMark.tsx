interface BrandMarkProps {
  size?: number;
  className?: string;
}

export function BrandMark({ size = 24, className = '' }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="2"
        y="2"
        width="24"
        height="24"
        rx="6"
        className="fill-[#18181B] dark:fill-[#F4F4F5]"
      />
      <rect
        x="7"
        y="7"
        width="9"
        height="9"
        rx="2.2"
        className="fill-white dark:fill-[#15151B]"
      />
      <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2" fill="#7C3AED" />
    </svg>
  );
}
