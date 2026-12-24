import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

/** Keeps the navigation usable when a page breaks, or cannot be loaded. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="flex flex-col items-start gap-2 rounded-md bg-danger-container p-4">
        <p className="text-destructive">This page could not be shown.</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Reload
        </Button>
      </div>
    )
  }
}
