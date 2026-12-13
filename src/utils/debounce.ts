export interface Debouncer<T extends (...args: never[]) => unknown> {
  (...args: Parameters<T>): void
  flush: () => void
  cancel: () => void
}

/** Creates a debounced version of `fn` that can be force-flushed on demand. */
export function createDebouncer<T extends (...args: never[]) => unknown>(
  fn: T,
  wait: number,
): Debouncer<T> {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pendingArgs: Parameters<T> | null = null

  const debounced = ((...args: Parameters<T>) => {
    pendingArgs = args
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = null
      if (pendingArgs) {
        const argsToRun = pendingArgs
        pendingArgs = null
        fn(...argsToRun)
      }
    }, wait)
  }) as Debouncer<T>

  debounced.flush = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    if (pendingArgs) {
      const argsToRun = pendingArgs
      pendingArgs = null
      fn(...argsToRun)
    }
  }

  debounced.cancel = () => {
    if (timer) {
      clearTimeout(timer)
      timer = null
    }
    pendingArgs = null
  }

  return debounced
}
