import { ComponentType, lazy, Suspense, type ReactNode } from 'react'

interface DynamicOptions {
  loading?: () => ReactNode
  ssr?: boolean
}

export default function dynamic<P extends object>(
  loader: () => Promise<{ default: ComponentType<P> } | ComponentType<P>>,
  options?: DynamicOptions
): ComponentType<P> {
  const LazyComponent = lazy(async () => {
    const mod = await loader()
    return 'default' in mod ? mod : { default: mod }
  })

  return function DynamicWrapper(props: P) {
    const fallback = options?.loading ? options.loading() : null
    return (
      <Suspense fallback={fallback}>
        <LazyComponent {...props} />
      </Suspense>
    )
  }
}
