import { LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAccount } from '../context/AccountContext'
import { useResetInventory } from '../context/InventoryContext'
import { ApiError, logoutAdmin, logoutEmployee } from '../lib/api'

const Nav = () => {
  const navigate = useNavigate()
  const resetInventory = useResetInventory()
  const { name: accountName, storeName, role, clear } = useAccount()
  const isEmployee = role === 'user' || sessionStorage.getItem('role') === 'user'
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)
  const displayStoreName = storeName ?? 'Erusea Store'

  // Ends the session for the role saved at login, then opens that role's login form
  const logOut = async () => {
    if (isLoggingOut) return
    const currentRole = sessionStorage.getItem('role') === 'user' ? 'user' : 'admin'
    setIsLoggingOut(true)
    setLogoutError(null)

    try {
      await (currentRole === 'user' ? logoutEmployee() : logoutAdmin())
    } catch (error) {
      // 401 means the session had already ended, so there is nothing left to end
      if (!(error instanceof ApiError && error.status === 401)) {
        setLogoutError("Couldn't log out. Please try again.")
        setIsLoggingOut(false)
        return
      }
    }

    sessionStorage.removeItem('role')
    clear()
    resetInventory()
    navigate(`/login?type=${currentRole}&mode=login`)
  }

  return (
    <nav aria-label="Main navigation" className="flex justify-between px-10.5 py-2 shadow-[0_1px_3px_rgba(0,0,0,0.2)]">
      <div>
        <Link to="/dashboard" aria-label="Erusea Store dashboard">
          <h1 className="text-[32px] font-bold">{displayStoreName}</h1>
          <h3 className="text-[16px] font-bold text-accent">Erusea</h3>
        </Link>
      </div>

      <div className="flex justify-between gap-10 items-center">
        <NavLink
          to="/dashboard"
          aria-label="Dashboard"
          className={({ isActive }) =>
            `flex flex-wrap px-4 py-2 items-center justify-center rounded-md font-medium text-[20px] fhd:14px ${isActive ? 'text-accent bg-secaccent' : 'text-textprimary hover:text-accent'
            }`
          }
        >
          Dashboard
        </NavLink>
        <NavLink
          to="/transaction-history"
          className={({ isActive }) =>
            `flex flex-wrap px-4 py-2 items-center justify-center rounded-md font-medium text-[20px] ${isActive ? 'text-accent bg-secaccent' : 'text-textprimary hover:text-accent'
            }`
          }
        >
          Transaction
        </NavLink>

        <NavLink
          to="/inventory"
          className={({ isActive }) =>
            `flex flex-wrap px-4 py-2 items-center justify-center rounded-md font-medium text-[20px] ${isActive ? 'text-accent bg-secaccent' : 'text-textprimary hover:text-accent'
            }`
          }
        >
          Inventory
        </NavLink>

        {!isEmployee && (
          <NavLink
            to="/employee-management"
            className={({ isActive }) =>
              `flex flex-wrap px-4 py-2 items-center justify-center rounded-md font-medium text-[20px] ${isActive ? 'text-accent bg-secaccent' : 'text-textprimary hover:text-accent'
              }`
            }
          >
            Employee Management
          </NavLink>
        )}
      </div>

      <div className="flex justify-between gap-5 items-center">
        <span aria-hidden="true" />
        <div>
          <h3 className="font-medium text-[20px]">
            <span className="sr-only">Signed in as </span>
            {accountName}
          </h3>
        </div>

        <button
          type="button"
          onClick={() => void logOut()}
          disabled={isLoggingOut}
          className='flex justify-between text-warning cursor-pointer disabled:cursor-not-allowed disabled:opacity-60'
        >
          <LogOutIcon aria-hidden="true" />
          <span className=''>Logout</span>
        </button>

        {logoutError && (
          <p role="alert" className="text-warning text-sm">{logoutError}</p>
        )}
      </div>
    </nav>
  )
}

export default Nav