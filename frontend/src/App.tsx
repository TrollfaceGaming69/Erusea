import { Suspense, lazy } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import MainLayout from './layouts/MainLayout'
import Login from './pages/Login'
import LandingPage from './pages/LandingPage'
import RequireAuth from './components/RequireAuth'
import { AccountProvider } from './context/AccountContext'
import { InventoryProvider } from './context/InventoryContext'

const Category = lazy(() => import('./pages/Category'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Inventory = lazy(() => import('./pages/Inventory'))
const EmployeeManagement = lazy(() => import('./pages/EmployeeManagement'))
const Transaction = lazy(() => import('./pages/Transaction'))
const TransactionPage = lazy(() => import('./pages/TransactionPage'))
const TransactionDetail = lazy(() => import('./pages/TransactionDetail'))
const Payment = lazy(() => import('./pages/Payment'))
const Confirmation = lazy(() => import('./pages/Confirmation'))
const StoreCreation = lazy(() => import('./pages/StoreCreation'))

const App = () => {
  return (
    <BrowserRouter>
      <InventoryProvider>
        <AccountProvider>
          <Suspense fallback={<div className="min-h-svh bg-bg" aria-busy="true" />}>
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
                <RequireAuth>
                  <main
                    id="main-content"
                    tabIndex={-1}
                    className="mx-4 my-5 py-8 focus:outline-none sm:mx-40"
                  >
                    <Category />
                  </main>
                </RequireAuth>
              }
            />
            <Route
              path="transactions"
              element={
                <RequireAuth>
                  <main
                    id="main-content"
                    tabIndex={-1}
                    className="px-4 py-8 focus:outline-none sm:px-10 laptop:px-22"
                  >
                    <Transaction />
                  </main>
                </RequireAuth>
              }
            />
            <Route
              path="payment"
              element={
                <RequireAuth>
                  <main
                    id="main-content"
                    tabIndex={-1}
                    className="px-4 py-8 focus:outline-none sm:px-10 laptop:px-22"
                  >
                    <Payment />
                  </main>
                </RequireAuth>
              }
            />
            <Route
              path="confirmation"
              element={
                <RequireAuth>
                  <main
                    id="main-content"
                    tabIndex={-1}
                    className="px-4 py-8 focus:outline-none sm:px-10 laptop:px-22"
                  >
                    <Confirmation />
                  </main>
                </RequireAuth>
              }
            />
            <Route
              path="transaction-detail/:id?"
              element={
                <RequireAuth>
                  <main
                    id="main-content"
                    tabIndex={-1}
                    className="mx-4 my-5 py-8 focus:outline-none sm:mx-40"
                  >
                    <TransactionDetail />
                  </main>
                </RequireAuth>
              }
            />
            <Route
              element={
                <RequireAuth>
                  <MainLayout />
                </RequireAuth>
              }
            >
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="transaction-history" element={<TransactionPage />} />
              <Route path="inventory" element={<Inventory />} />
              <Route
                path="employee-management"
                element={
                  <RequireAuth allow={['admin']}>
                    <EmployeeManagement />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Route>
            </Routes>
          </Suspense>
        </AccountProvider>
      </InventoryProvider>
    </BrowserRouter>
  )
}

export default App