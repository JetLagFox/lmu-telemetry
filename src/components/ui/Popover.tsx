import { useEffect, useRef, useState, type ReactNode } from 'react'

interface Props {
  trigger: (open: boolean) => ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right' | 'center'
  side?: 'bottom' | 'top'
  className?: string
  triggerClass?: string
  title?: string
}

/** Menú flotante propio: se cierra al hacer clic fuera o con Escape. */
export default function Popover({ trigger, children, align = 'left', side = 'bottom', className = '', triggerClass = '', title }: Props) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])
  return (
    <div className={`pop ${open ? 'open' : ''}`} ref={ref}>
      <button type="button" className={triggerClass} onClick={() => setOpen((o) => !o)} title={title} aria-expanded={open}>
        {trigger(open)}
      </button>
      <div className={`pop-panel ${align} ${side} ${className}`} role="menu">
        {children(() => setOpen(false))}
      </div>
    </div>
  )
}
