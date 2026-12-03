import { HashRouter, Routes, Route, Navigate } from 'react-router-dom'
import Landing from './pages/Landing'
import AppLayout from './components/AppLayout'
import Dashboard from './pages/Dashboard'
import Students from './pages/Students'
import StudentCard from './pages/StudentCard'
import Decisions from './pages/Decisions'
import DataUpload from './pages/DataUpload'
import ModelQuality from './pages/ModelQuality'
import StudentMe from './pages/StudentMe'
import Attendance from './pages/Attendance'
import Gpa from './pages/Gpa'
import CheckIn from './pages/CheckIn'
import Alerts from './pages/Alerts'
import Analytics from './pages/Analytics'
import Report from './pages/Report'
import Journal from './pages/Journal'

// HashRouter: прототип открывается с любого статического хостинга без настройки сервера
export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/checkin" element={<CheckIn />} />
        <Route path="/app" element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="students" element={<Students />} />
          <Route path="student/:id" element={<StudentCard />} />
          <Route path="decisions" element={<Decisions />} />
          <Route path="data" element={<DataUpload />} />
          <Route path="model" element={<ModelQuality />} />
          <Route path="me" element={<StudentMe />} />
          <Route path="attendance" element={<Attendance />} />
          <Route path="gpa" element={<Gpa />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="report" element={<Report />} />
          <Route path="journal" element={<Journal />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  )
}
