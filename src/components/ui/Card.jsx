import { forwardRef } from 'react'
import { cn } from '../../lib/utils.js'

export const Card = forwardRef(function Card({ className, ...props }, ref) {
  return <div ref={ref} className={cn('surface', className)} {...props} />
})

export function CardHeader({ className, ...props }) {
  return <div className={cn('flex flex-col gap-1 p-5 pb-3', className)} {...props} />
}

export function CardTitle({ className, ...props }) {
  return <h3 className={cn('text-base font-semibold tracking-tight text-foreground', className)} {...props} />
}

export function CardDescription({ className, ...props }) {
  return <p className={cn('text-sm text-muted-foreground', className)} {...props} />
}

export function CardContent({ className, ...props }) {
  return <div className={cn('p-5 pt-0', className)} {...props} />
}

export function CardFooter({ className, ...props }) {
  return <div className={cn('flex items-center gap-3 p-5 pt-0', className)} {...props} />
}

export default Card
