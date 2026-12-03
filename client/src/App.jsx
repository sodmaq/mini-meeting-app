import { Route, Routes } from 'react-router-dom';
import { UserProvider } from './context/UserContext.jsx';
import Landing from './pages/Landing.jsx';
import Meeting from './pages/Meeting.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <UserProvider>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/room/:roomId" element={<Meeting />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </UserProvider>
  );
}
