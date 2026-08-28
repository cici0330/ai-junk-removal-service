import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import Home from './pages/Home'
import Login from './pages/Login'
import MyRequests from './pages/MyRequests'
import NewRequest from './pages/NewRequest'
import RequestDetail from './pages/RequestDetail'
import StaffBoard from './pages/StaffBoard'
import StaffRequestDetail from './pages/StaffRequestDetail'
import { getToken, isStaff } from './lib/api'

function RequireAuth({ children }) {
  return getToken() ? children : <Navigate to="/login" replace />
}

function RequireStaff({ children }) {
  if (!getToken()) return <Navigate to="/staff/login" replace />
  if (!isStaff()) return <Navigate to="/requests" replace />
  return children
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/staff/login" element={<Login staffMode />} />

        <Route path="/requests" element={<RequireAuth><MyRequests /></RequireAuth>} />
        <Route path="/new" element={<RequireAuth><NewRequest /></RequireAuth>} />
        <Route path="/requests/:id" element={<RequireAuth><RequestDetail /></RequireAuth>} />

        <Route path="/staff" element={<RequireStaff><StaffBoard /></RequireStaff>} />
        <Route path="/staff/requests/:id" element={<RequireStaff><StaffRequestDetail /></RequireStaff>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
