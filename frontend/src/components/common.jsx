import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import '../styles/layout.css';

export default function Common({ user, children }) {
  const navigate = useNavigate();

  // --- 네비게이션 바 스크롤 감지 로직 ---
  const [visible, setVisible] = useState(true);
  const [prevScrollPos, setPrevScrollPos] = useState(0);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [me, setMe] = useState(null);
  const [iconError, setIconError] = useState(false);
  const [iconVersion, setIconVersion] = useState(0);

  const loadMe = async () => {
    try {
      const res = await fetch('/api/me', { credentials: 'include' });
      if (res.ok) setMe(await res.json());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (user) loadMe();
  }, [user]);

  useEffect(() => {
    if (dropdownOpen) loadMe();
  }, [dropdownOpen]);

  useEffect(() => {
    const handleProfileUpdated = () => loadMe();
    const handleIconUpdated = () => {
      setIconError(false);
      setIconVersion(Date.now());
    };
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
      const isVisible = prevScrollPos > currentScrollPos || currentScrollPos < 10;
      setVisible(isVisible);
      setPrevScrollPos(currentScrollPos);
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, [prevScrollPos]);

  // 드롭다운 외부 클릭 감지
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // --- 실제 로그아웃 처리 함수 ---
  const handleLogout = async () => {
    try {
      // 1. 서버에 로그아웃 요청 (쿠키 삭제 처리)
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch (err) {
      console.error('로그아웃 요청 중 오류 발생:', err);
    } finally {
      // 2. 현재 URL에 있던 디버그 쿼리 스트링(예: ?debug=1)을 보존한 채 루트로 이동
      const searchParams = window.location.search;
      window.location.href = `/${searchParams}`;
    }
  };

  // --- 푸터 연도 계산 ---
  const currentYear = new Date().getFullYear();
  const yearDisplay = currentYear > 2026 ? `2026~${currentYear}` : '2026';

  return (
    <div className="layout-root">
      {/* 1. 공통 반응형 네비게이션 바 */}
      <nav className={`nav-bar ${visible ? 'nav-visible' : 'nav-hidden'}`}>
        <div className="nav-container">
          {/* PC 상단바 전용: 왼쪽 끝 파비콘 로고 + 학교 아이콘 (누르면 /home 이동, 디버그 유지) */}
          <div className="nav-brand-group">
            <button 
              className="nav-brand" 
              onClick={() => navigate(`/home${window.location.search}`)} 
              title="홈으로 이동"
            >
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

          {/* 기존 메뉴 아이콘 영역 */}
          <div className="nav-menu-group">
            {/* 편지 로고 */}
            <button className="nav-item" onClick={() => navigate(`/letters${window.location.search}`)} title="편지">
              <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
              <span className="nav-label">편지</span>
            </button>

            {/* 사람들 로고 (선생님에게는 숨김) */}
            {user?.role !== 'TEACHER' && (
              <button className="nav-item" onClick={() => navigate(`/people${window.location.search}`)} title="사람 목록">
                <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
                <span className="nav-label">목록</span>
              </button>
            )}

            {/* 학교 관리자 메뉴 */}
            {user?.isAdmin && (
              <button className="nav-item" onClick={() => navigate(`/admin${window.location.search}`)} title="관리">
                <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 21h18" />
                  <path d="M5 21V7l7-4 7 4v14" />
                  <path d="M9 21v-6h6v6" />
                  <path d="M9 10h.01M15 10h.01M12 10h.01" />
                </svg>
                <span className="nav-label">관리</span>
              </button>
            )}

            {/* 계정 로고 & 드롭다운 */}
            <div className="nav-item-wrapper" ref={dropdownRef}>
              <button className="nav-item" onClick={() => setDropdownOpen(!dropdownOpen)} title="계정">
                <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span className="nav-label">계정</span>
              </button>

              {dropdownOpen && (
                <div className="dropdown-menu">
                  {/* 프로필 박스 */}
                  <div className="dropdown-profile">
                    {me?.photo ? (
                      <img className="dropdown-profile-photo" src={`data:image/webp;base64,${me.photo}`} alt="프로필 사진" />
                    ) : (
                      <div className="dropdown-profile-photo placeholder">{user?.name?.slice(0, 1) || '?'}</div>
                    )}
                    <div className="dropdown-profile-info">
                      <div className="dropdown-profile-name">{me?.name || user?.name || '사용자'}</div>
                      <div className="dropdown-profile-role">
                        {user?.role === 'TEACHER' ? '선생님' : '학생'}
                        {me?.schoolName ? ` · ${me.schoolName}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="dropdown-divider" />

                  <button className="dropdown-item" onClick={() => { setDropdownOpen(false); navigate('/profile'); }}>
                    내 정보
                  </button>

                  {user?.isAdmin && (
                    <button className="dropdown-item" onClick={() => { setDropdownOpen(false); navigate('/admin'); }}>
                      관리
                    </button>
                  )}

                  <div className="dropdown-divider" />

                  {/* 로그아웃 버튼 */}
                  <button className="dropdown-item danger" onClick={() => { setDropdownOpen(false); handleLogout(); }}>
                    로그아웃
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </nav>

      {/* 2. 본문 컨텐츠 수신 영역 */}
      <main className="main-content">
        {children}
      </main>

      {/* 3. 공통 푸터 */}
      <footer className="footer-container">
        <div className="footer-content">
          <p className="copyright">
            © {yearDisplay} Letters. All rights reserved.
          </p>
          <div className="footer-links">
            <a
              href="https://raw.githubusercontent.com/Daumss/Letters/refs/heads/main/LICENSE"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              LICENSE
            </a>
            <span className="divider">•</span>
            <a
              href="https://github.com/Daumss/Letters"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              Source Code
            </a>
            <span className="divider">•</span>
            <span className="contact-placeholder">Contact (Image)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}

