import { LogOutIcon } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { ApiError, logoutAdmin, logoutEmployee } from '../lib/api'

const Nav = () => {
  const navigate = useNavigate()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [logoutError, setLogoutError] = useState<string | null>(null)

  // Ends the session for the role saved at login, then opens that role's login form
  const logOut = async () => {
    if (isLoggingOut) return
    const role = localStorage.getItem('role') === 'user' ? 'user' : 'admin'
    setIsLoggingOut(true)
    setLogoutError(null)

    try {
      await (role === 'user' ? logoutEmployee() : logoutAdmin())
    } catch (error) {
      // 401 means the session had already ended, so there is nothing left to end
      if (!(error instanceof ApiError && error.status === 401)) {
        setLogoutError("Couldn't log out. Please try again.")
        setIsLoggingOut(false)
        return
      }
    }

    localStorage.removeItem('role')
    navigate(`/login?type=${role}&mode=login`)
  }

  return (
    <nav aria-label="Main navigation" className="flex justify-between px-10.5 py-2 shadow-[0_1px_3px_rgba(0,0,0,0.2)]">
      <div>
        <Link to="/dashboard" aria-label="Erusea Store dashboard">
          <h1 className="text-[32px] font-bold">StoreName</h1>
          <h3 className="text-[16px] font-bold text-accent">Erusea</h3>
        </Link>
      </div>

      <div className="flex justify-between gap-10 items-center">
        <NavLink
          to="/dashboard"
          aria-label="Dashboard"
          className="flex flex-wrap px-4 py-2 items-center justify-center rounded-md text-accent bg-secaccent font-medium text-[20px] fhd:14px"
        >
          Dashboard
        </NavLink>
        <NavLink
          to="/transactions"
          className="flex flex-wrap px-4 py-2 items-center justify-center rounded-md font-medium text-[20px]"
        >
          Transaction
        </NavLink>

        <NavLink to="/inventory"
          className="flex flex-wrap px-4 py-2 items-center justify-center rounded-md font-medium text-[20px]">
          Inventory
        </NavLink>

        <NavLink to="/employee-management"
          className="flex flex-wrap px-4 py-2 items-center justify-center rounded-md font-medium text-[20px]">
          Employee Management
        </NavLink>
      </div>

      <div className="flex justify-between gap-5 items-center">
        <span aria-hidden="true" />
        <Link to="/login">
          <h3 className="font-medium text-[20px]">
            <span className="sr-only">Signed in as </span>
            Username
          </h3>
        </Link>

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
