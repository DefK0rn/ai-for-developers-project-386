import '@mantine/core/styles.css';

import { MantineProvider } from '@mantine/core';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import BookingPagePlaceholder from './BookingPagePlaceholder.tsx';
import LandingPage from './LandingPage.tsx';

export default function App() {
  return (
    <MantineProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/book" element={<BookingPagePlaceholder />} />
        </Routes>
      </BrowserRouter>
    </MantineProvider>
  );
}
