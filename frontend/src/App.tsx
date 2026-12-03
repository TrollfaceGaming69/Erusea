import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import MainLayout from './layouts/MainLayout'
import Category from './pages/Category'
import Dashboard from './pages/Dashboard'
import Inventory from './pages/Inventory'
import EmployeeManagement from './pages/EmployeeManagement'
import Login from './pages/Login'
import LandingPage from './pages/LandingPage'
import Transaction from './pages/Transaction'
import Payment from './pages/Payment'
import Confirmation from './pages/Confirmation'
import StoreCreation from './pages/StoreCreation'
import { InventoryProvider } from './context/InventoryContext'

const App = () => {
  return (
    <BrowserRouter>
      <InventoryProvider>
        <Routes>
        <Route index element={<LandingPage />} />
        <Route path="login" element={<Login />} />
        <Route
          path="store-creation"
          element={
            <main
              id="main-content"
              tabIndex={-1}
              className="flex min-h-svh items-center justify-center px-4 py-8 focus:outline-none"
            >
              <StoreCreation />
            </main>
          }
        />
        <Route
          path="category"
          element={
            <main
              id="main-content"
              tabIndex={-1}
              className="mx-4 my-5 py-8 focus:outline-none sm:mx-40"
            >
              <Category />
            </main>
          }
        />
        <Route
          path="transactions"
          element={
            <main
              id="main-content"
              tabIndex={-1}
              className="px-4 py-8 focus:outline-none sm:px-10 laptop:px-22"
            >
              <Transaction />
            </main>
          }
        />
        <Route
          path="payment"
          element={
            <main
              id="main-content"
              tabIndex={-1}
              className="px-4 py-8 focus:outline-none sm:px-10 laptop:px-22"
            >
              <Payment />
            </main>
          }
        />
        <Route
          path="confirmation"
          element={
            <main
              id="main-content"
              tabIndex={-1}
              className="px-4 py-8 focus:outline-none sm:px-10 laptop:px-22"
            >
              <Confirmation />
            </main>
          }
        />
        <Route element={<MainLayout />}>
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path='employee-management' element={<EmployeeManagement />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
      </InventoryProvider>
    </BrowserRouter>
  )
}

export default App
