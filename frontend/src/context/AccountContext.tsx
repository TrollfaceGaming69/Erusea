import {
  createContext,
  startTransition,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { ApiError, fetchAdminMe, fetchMe } from '../lib/api'
import { useResetInventory } from './InventoryContext'

type Role = 'admin' | 'user'

type AccountState = {
  status: 'loading' | 'signed-in' | 'signed-out'
  role: Role | null
  name: string
  storeName: string | null
  permissions: string[]
}

type AccountContextValue = AccountState & {
  /** Loads the account for the role saved in sessionStorage. */
  refresh: () => void
  /** Forgets the account, used on logout. */
  clear: () => void
}

const SIGNED_OUT: AccountState = {
  status: 'signed-out',
  role: null,
  name: '',
  storeName: null,
  permissions: [],
}

const AccountContext = createContext<AccountContextValue | null>(null)

const readRole = (): Role | null => {
  const role = sessionStorage.getItem('role')
  return role === 'admin' || role === 'user' ? role : null
}

const fetchAccount = async (role: Role) => {
  if (role === 'user') {
    const user = await fetchMe()
    return {
      name: user.name,
      storeName: user.store.store_name,
      permissions: user.permissions,
    }
  }

  const admin = await fetchAdminMe()
  return {
    name: admin.name,
    storeName: admin.store?.store_name ?? null,
    permissions: [],
  }
}

export const AccountProvider = ({ children }: { children: ReactNode }) => {
  const resetInventory = useResetInventory()
  const [account, setAccount] = useState<AccountState>({
    status: 'loading',
    role: null,
    name: '',
    storeName: null,
    permissions: [],
  })
  // Bumped by every load and clear(), so older results are ignored
  const requestRef = useRef(0)

  const load = useCallback(
    async (isCurrent: () => boolean = () => true) => {
      const request = ++requestRef.current
      const isStale = () => request !== requestRef.current || !isCurrent()
      const role = readRole()

      if (!role) {
        setAccount(SIGNED_OUT)
        return
      }

      setAccount({
        status: 'loading',
        role,
        name: '',
        storeName: null,
        permissions: [],
      })

      try {
        const details = await fetchAccount(role)
        if (isStale()) return

        sessionStorage.removeItem('lastRole')
        setAccount({ status: 'signed-in', role, ...details })
      } catch (error) {
        if (isStale()) return

        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          // Lets RequireAuth open the login form for the role that expired
          sessionStorage.setItem('lastRole', role)
          sessionStorage.removeItem('role')
          resetInventory()
          setAccount(SIGNED_OUT)
          return
        }

        // A temporary outage shouldn't log anyone out
        setAccount({
          status: 'signed-in',
          role,
          name: '',
          storeName: null,
          permissions: [],
        })
      }
    },
    [resetInventory]
  )

  useEffect(() => {
    let isCurrent = true

    void load(() => isCurrent)

    return () => {
      isCurrent = false
    }
  }, [load])

  const refresh = useCallback(() => {
    void load()
  }, [load])

  const clear = useCallback(() => {
    requestRef.current += 1
    // Same priority as the router's navigation, so RequireAuth doesn't see
    // "signed-out" on the old page and override the logout redirect
    startTransition(() => setAccount(SIGNED_OUT))
  }, [])

  return (
    <AccountContext.Provider value={{ ...account, refresh, clear }}>
      {children}
    </AccountContext.Provider>
  )
}

export const useAccount = () => {
  const context = useContext(AccountContext)
  if (!context) {
    throw new Error('useAccount must be used within an AccountProvider')
  }
  return context
}