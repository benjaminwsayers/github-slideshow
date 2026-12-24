interface PinStarIconProps {
  size?: number
  monochrome?: boolean
  className?: string
  title?: string
}

const STAR_PIN =
  'M11.22 0.58 L11.22 19.72 L9.72 19.72 L9.72 12.62 C9.52 10.42 6.42 8.88 2.02 7.42 C6.42 5.96 9.52 4.42 11.22 0.58 Z'

const CUP_RING =
  'M10.47 19.18c2.62 0 4.74.74 4.74 1.64s-2.12 1.64-4.74 1.64-4.74-.74-4.74-1.64 2.12-1.64 4.74-1.64Zm0 .82c-1.86 0-3.36.37-3.36.82s1.5.82 3.36.82 3.36-.37 3.36-.82-1.5-.82-3.36-.82Z'

const PENNANT = 'M12.12 5.48 Q16.55 6.42 21.08 7.42 Q16.55 8.42 12.12 9.36 Z'

export function PinStarIcon({
  size = 16,
  monochrome = false,
  className,
  title,
}: PinStarIconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
    >
      {title ? <title>{title}</title> : null}
      <path d={STAR_PIN} fill="currentColor" />
      <path d={CUP_RING} fill="currentColor" fillRule="evenodd" />
      <path d={PENNANT} fill={monochrome ? 'currentColor' : '#D6B36A'} />
    </svg>
  )
}
