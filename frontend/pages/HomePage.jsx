import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Common from '../src/components/common';
import { useUser } from '../src/useUser';
import { syncPushIfGranted } from '../src/push';

export default function HomePage() {
  const navigate = useNavigate();
  const { user, loading } = useUser();
  const [home, setHome] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && !user) navigate('/login', { replace: true });
  }, [loading, user, navigate]);

  useEffect(() => {
    if (!user) return;
    syncPushIfGranted();
    fetch('/api/letters/home', { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '메인 정보를 불러오지 못했습니다.');
        setHome(data);
      })
      .catch((err) => setError(err.message));
  }, [user]);

  if (loading || !user) return null;

  return (
    <Common user={user}>
      <div className="page">
        <h1 className="page-title">메인</h1>
        {error && <p className="error-text">{error}</p>}

        {home && user.role === 'STUDENT' && (
          <div className="stat-row">
            <div className="stat-card">
              <div className="stat-value">{home.writtenLetterCount}</div>
              <div className="stat-label">쓴 편지</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{home.writtenTeacherCount}</div>
              <div className="stat-label">편지 보낸 선생님</div>
            </div>
            <div className="stat-card">
              <div className="stat-value">{home.unwrittenTeacherCount}</div>
              <div className="stat-label">아직 안 쓴 선생님</div>
            </div>
          </div>
        )}

        {home && user.role === 'TEACHER' && (
          <div className="stat-row">
            <div className="stat-card">
              <div className="stat-value">{home.receivedCount}</div>
              <div className="stat-label">받은 편지</div>
            </div>
          </div>
        )}

        <div className="action-row">
          {user.role === 'STUDENT' && (
            <button className="btn primary" onClick={() => navigate('/compose')}>편지 작성</button>
          )}
          <button className="btn" onClick={() => navigate('/letters')}>편지 목록</button>
          <button className="btn" onClick={() => navigate('/profile')}>내 정보</button>
        </div>

        <section className="section">
          <h2>학교 전체 편지</h2>
          {home && home.schoolLetters.length === 0 && <p className="muted">아직 학교 전체 편지가 없습니다.</p>}
          <ul className="list">
            {home && home.schoolLetters.map((letter) => (
              <li key={letter.id} className="list-item clickable" onClick={() => navigate(`/letters/${letter.id}`)}>
                <div className="list-item-title">{letter.title || '(제목 없음)'}</div>
                <div className="list-item-meta">
                  {letter.sender_name} · {new Date(letter.created_at).toLocaleDateString('ko-KR')}
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Common>
  );
}
