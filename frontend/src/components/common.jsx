import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/layout.css';
import { apiFetch, setCsrfToken } from '../api';

export default function Common({ user, children }) {
  const navigate = useNavigate();
  const [visible, setVisible] = useState(true);
  const [prevScrollPos, setPrevScrollPos] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [me, setMe] = useState(null);
  const [iconError, setIconError] = useState(false);
  const [iconVersion, setIconVersion] = useState(0);

  const loadMe = async () => {
    try { setMe(await apiFetch('/api/me')); } catch {}
  };

  useEffect(() => { if (user) loadMe(); }, [user]);
  useEffect(() => { if (dropdownOpen) loadMe(); }, [dropdownOpen]);
  useEffect(() => {
    const handleProfileUpdated = () => loadMe();
    const handleIconUpdated = () => { setIconError(false); setIconVersion(Date.now()); };
    window.addEventListener('profile-updated', handleProfileUpdated);
    window.addEventListener('school-icon-updated', handleIconUpdated);
    return () => {
      window.removeEventListener('profile-updated', handleProfileUpdated);
      window.removeEventListener('school-icon-updated', handleIconUpdated);
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const currentScrollPos = window.pageYOffset;
      setVisible(prevScrollPos > currentScrollPos || currentScrollPos < 10);
      setPrevScrollPos(currentScrollPos);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [prevScrollPos]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) setDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        for (const reg of regs) {
          const sub = await reg.pushManager.getSubscription();
          if (sub) {
            const endpoint = sub.endpoint;
            await sub.unsubscribe().catch(() => {});
            await apiFetch('/api/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint }) }).catch(() => {});
          }
        }
      }
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setCsrfToken('');
      window.location.href = `/${window.location.search}`;
    }
  };

  const currentYear = new Date().getFullYear();
  const yearDisplay = currentYear > 2026 ? `2026~${currentYear}` : '2026';

  return (
    <div className="layout-root">
      <nav className={`nav-bar ${visible ? 'nav-visible' : 'nav-hidden'}`}>
        <div className="nav-container">
          <div className="nav-brand-group">
            <button className="nav-brand" onClick={() => navigate(`/home${window.location.search}`)} title="홈으로 이동">
              <img src="/favicon.png" alt="Favicon" className="nav-favicon" />
            </button>
            {user?.schoolId && !iconError && (
              <img
                key={`${user.schoolId}-${iconVersion}`}
                src={`/api/me/schools/${user.schoolId}/icon${iconVersion ? `?v=${iconVersion}` : ''}`}
                alt="학교 아이콘"
                className="nav-school-icon"
                onError={() => setIconError(true)}
              />
            )}
          </div>

          <div className="nav-menu-group">
            <button className="nav-item" onClick={() => navigate(`/letters${window.location.search}`)} title="편지">
              <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" /><polyline points="22,6 12,13 2,6" /></svg>
              <span className="nav-label">편지</span>
            </button>

            {user?.role !== 'TEACHER' && (
              <button className="nav-item" onClick={() => navigate(`/people${window.location.search}`)} title="사람 목록">
                <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
                <span className="nav-label">목록</span>
              </button>
            )}

            {(user?.isAdmin || user?.isGlobalAdmin) && (
              <button className="nav-item" onClick={() => navigate(`/admin${window.location.search}`)} title="관리">
                <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 21h18" /><path d="M5 21V7l7-4 7 4v14" /><path d="M9 21v-6h6v6" /><path d="M9 10h.01M15 10h.01M12 10h.01" /></svg>
                <span className="nav-label">관리</span>
              </button>
            )}

            <div className="nav-item-wrapper" ref={dropdownRef}>
              <button className="nav-item" onClick={() => setDropdownOpen(!dropdownOpen)} title="계정">
                <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
                <span className="nav-label">계정</span>
              </button>
              {dropdownOpen && (
                <div className="dropdown-menu">
                  <div className="dropdown-profile">
                    {me?.photo ? <img className="dropdown-profile-photo" src={`data:image/webp;base64,${me.photo}`} alt="프로필 사진" /> : <div className="dropdown-profile-photo placeholder">{user?.name?.slice(0, 1) || '?'}</div>}
                    <div className="dropdown-profile-info">
                      <div className="dropdown-profile-name">{me?.name || user?.name || '사용자'}</div>
                      <div className="dropdown-profile-role">{user?.role === 'TEACHER' ? '선생님' : '학생'}{me?.schoolName ? ` · ${me.schoolName}` : ''}</div>
                    </div>
                  </div>
                  <div className="dropdown-divider" />
                  <button className="dropdown-item" onClick={() => { setDropdownOpen(false); navigate('/profile'); }}>내 정보</button>
                  {(user?.isAdmin || user?.isGlobalAdmin) && <button className="dropdown-item" onClick={() => { setDropdownOpen(false); navigate('/admin'); }}>관리</button>}
                  <div className="dropdown-divider" />
                  <button className="dropdown-item danger" onClick={() => { setDropdownOpen(false); handleLogout(); }}>로그아웃</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>
      <main className="main-content">{children}</main>
      <footer className="footer-container">
        <div className="footer-content">
          <p className="copyright">© {yearDisplay} Letters. All rights reserved.</p>
          <div className="footer-links">
            <a href="https://raw.githubusercontent.com/Daumss/Letters/refs/heads/main/LICENSE" target="_blank" rel="noopener noreferrer" className="footer-link">LICENSE</a>
            <span className="divider">•</span>
            <a href="https://github.com/Daumss/Letters" target="_blank" rel="noopener noreferrer" className="footer-link">Source Code</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
