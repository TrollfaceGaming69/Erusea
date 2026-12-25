import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAccount } from '../context/AccountContext'

type RequireAuthProps = {
  children: ReactNode
  allow?: ('admin' | 'user')[]
}

const RequireAuth = ({ children, allow }: RequireAuthProps) => {
  const { status, role, name, storeName } = useAccount()

  if (status === 'loading') {
    return <p className="py-20 text-center text-sm text-textsecondary">Loading…</p>
  }

  if (status === 'signed-out') {
    const lastRole = sessionStorage.getItem('lastRole')
    return <Navigate to={`/login?mode=login&type=${lastRole === 'user' ? 'user' : 'admin'}`} replace />
  }

  if (allow && (!role || !allow.includes(role))) {
    return <Navigate to="/dashboard" replace />
  }

  // An empty name means the account couldn't be loaded, so the store is unknown
  if (role === 'admin' && name !== '' && storeName === null) {
    return <Navigate to="/store-creation" replace />
  }

  return children
}

export default RequireAuth