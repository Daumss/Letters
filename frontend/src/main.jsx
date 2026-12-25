import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';

import './styles/layout.css';

import LoginPage from '../pages/LoginPage';
import InvitationPage from '../pages/InvitationPage';
import HomePage from '../pages/HomePage';
import ProfilePage from '../pages/ProfilePage';
import PeoplePage from '../pages/PeoplePage';
import LettersPage from '../pages/LettersPage';
import ComposePage from '../pages/ComposePage';
import AdminPage from '../pages/AdminPage';

function ErrorFallback({ error, resetErrorBoundary }) {
  return (
    <div style={{ padding: '20px', color: 'red', textAlign: 'center' }}>
      <h2>일부 화면에 오류가 발생했습니다.</h2>
      <pre style={{ color: '#666' }}>{error.message}</pre>
      <button onClick={resetErrorBoundary}>다시 시도</button>
    </div>
  );
}

function RootApp() {
  return (
    <BrowserRouter>
      <ErrorBoundary FallbackComponent={ErrorFallback}>
        <Routes>
          <Route path="/" element={<LoginPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/invitation" element={<InvitationPage />} />
          <Route path="/home" element={<HomePage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/people" element={<PeoplePage />} />
          <Route path="/letters" element={<LettersPage />} />
          <Route path="/letters/:id" element={<LettersPage />} />
          <Route path="/compose" element={<ComposePage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </BrowserRouter>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <RootApp />
  </StrictMode>
);
