import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '@/components/ui/EmptyState'
import { Button } from '@/components/ui/Button'
import { roleHome, useAuthStore } from '@/store/auth'

export function NotFoundPage() {
  const role = useAuthStore((s) => s.role)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated())
  return (
    <div className="app-bg flex min-h-dvh items-center justify-center p-8">
      <EmptyState
        icon={Compass}
        title="Nothing here"
        description="This page doesn't exist, or you don't have access to it."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link to={isAuthenticated ? roleHome(role) : '/careers'}>
              <Button variant="secondary" size="sm">
                {isAuthenticated ? 'Back to dashboard' : 'Browse open roles'}
              </Button>
            </Link>
            {!isAuthenticated && (
              <Link to="/login">
                <Button size="sm">Sign in</Button>
              </Link>
            )}
          </div>
        }
      />
    </div>
  )
}
