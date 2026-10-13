import { Link } from 'react-router-dom'
import { PhotoBanner } from '../components/ui/Photo.jsx'
import { IMAGES } from '../lib/images.js'
import { Compass, Home, Sparkles } from 'lucide-react'
import { Button } from '../components/ui/Button.jsx'

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <span className="mb-6 flex h-16 w-16 items-center justify-center rounded-3xl bg-navy-gradient shadow-lift">
        <Sparkles className="h-7 w-7 text-gold-400" aria-hidden />
      </span>
      <p className="num text-6xl font-bold tracking-tight text-foreground">404</p>
      <h1 className="mt-2 text-xl font-semibold tracking-tight">This page doesn&apos;t exist</h1>
        <PhotoBanner photo={IMAGES.heroAuth} eager className="max-w-md mx-auto" />
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        The link may be out of date, or the page may have moved. Your money is exactly where you left it.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Button asChild={false} onClick={() => window.history.back()} variant="outline">
          <Compass className="h-4 w-4" aria-hidden /> Go back
        </Button>
        <Link to="/">
          <Button>
            <Home className="h-4 w-4" aria-hidden /> Dashboard
          </Button>
        </Link>
      </div>
    </div>
  )
}
