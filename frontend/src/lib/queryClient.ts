import { QueryClient } from '@tanstack/react-query'

/** Shared with the assistant, which changes data outside React. */
export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } })
