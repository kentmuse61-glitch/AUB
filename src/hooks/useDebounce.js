import { useEffect, useState } from 'react'

/** Debounce any fast-changing value (search boxes, amount pads, sliders). */
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(id)
  }, [value, delay])
  return debounced
}

export default useDebounce
