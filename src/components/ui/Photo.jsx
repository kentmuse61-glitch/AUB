import { useLocation } from 'react-router-dom'
import { photoForRoute } from '../../lib/images.js'

/**
 * Brand photography, rendered consistently everywhere.
 *
 * Images are content, not chrome: they load lazily, decode async, sit in a
 * fixed-height clip (so layout never shifts while they arrive) and never push
 * the page wider than the viewport on phones.
 */
export function PhotoBanner({ photo, caption, tagline, alt, eager = false, className = '' }) {
  const src = photo?.src
  const finalAlt = alt ?? photo?.alt ?? ''
  const finalCaption = caption ?? photo?.caption
  const finalTagline = tagline ?? photo?.tagline

  if (!src) return null

  return (
    <figure
      className={`group relative mt-4 h-28 overflow-hidden rounded-2xl border border-border bg-navy-900 sm:h-36 ${className}`}
    >
      <img
        src={src}
        alt={finalAlt}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className="h-full w-full object-cover object-center transition-transform duration-700 group-hover:scale-[1.03]"
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy-950/80 via-navy-950/15 to-navy-950/5" aria-hidden />
      {finalCaption ? (
        <figcaption className="absolute inset-x-4 bottom-2.5 flex items-baseline justify-between gap-3">
          <span className="truncate text-xs font-semibold text-white drop-shadow-sm">{finalCaption}</span>
          {finalTagline ? (
            <span className="hidden shrink-0 text-2xs font-medium text-white/70 sm:block">{finalTagline}</span>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  )
}

/** Route-aware banner: every page that mounts it gets the scene for its path. */
export function RoutePhoto({ eager = false, className = '' }) {
  const location = useLocation()
  const photo = photoForRoute(location.pathname)
  return <PhotoBanner photo={photo} eager={eager} className={className} />
}

export default PhotoBanner
