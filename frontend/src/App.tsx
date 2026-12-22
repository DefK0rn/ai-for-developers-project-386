import '@mantine/core/styles.css';

import { MantineProvider } from '@mantine/core';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import BookingPage from './BookingPage.tsx';
import LandingPage from './LandingPage.tsx';

export default function App() {
  return (
    <MantineProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/book" element={<BookingPage />} />
        </Routes>
      </BrowserRouter>
    </MantineProvider>
  );
}
