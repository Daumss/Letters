import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Common from '../src/components/common';
import { useUser } from '../src/useUser';

const STUDENT_STATUS_LABEL = {
  NOT_INVITED: '초대 안 됨',
  INVITED: '초대됨 (미접속)',
  REJECTED: '거절함',
  JOINED: '가입됨'
};

export default function PeoplePage() {
  const navigate = useNavigate();
  const { user, loading } = useUser();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [createdLink, setCreatedLink] = useState('');

  useEffect(() => {
    if (!loading && !user) navigate('/login', { replace: true });
  }, [loading, user, navigate]);

  const load = async () => {
    try {
      const res = await fetch('/api/people', { credentials: 'include' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '목록을 불러오지 못했습니다.');
      setData(json);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (user) load();
  }, [user]);

  const copyLink = async (path) => {
    const url = `${window.location.origin}${path}`;
    setCreatedLink(url);
    try {
      await navigator.clipboard.writeText(url);
      setError('');
    } catch {
      window.prompt('아래 링크를 복사해 주세요.', url);
    }
  };

  const createInvitation = async () => {
    setError('');
    try {
      const res = await fetch('/api/people/invitations', {
        method: 'POST',
        credentials: 'include'
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '초대 링크 생성 실패');
      await copyLink(json.path);
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const invalidate = async (id) => {
    if (!window.confirm('이 초대 링크를 무효화하시겠습니까?')) return;
    setError('');
    try {
      const res = await fetch(`/api/people/invitations/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || '무효화 실패');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading || !user) return null;

  return (
    <Common user={user}>
      <div className="page">
        <h1 className="page-title">사람 목록</h1>
        {error && <p className="error-text">{error}</p>}

        {user.role === 'TEACHER' ? (
          <p className="muted">선생님은 사람 목록을 볼 수 없습니다.</p>
        ) : (
          <>
            <div className="action-row">
              <button className="btn primary" onClick={createInvitation}>새 초대 링크 만들기</button>
            </div>
            {createdLink && (
              <p className="muted">
                초대 링크: <a href={createdLink} target="_blank" rel="noreferrer">{createdLink}</a>
              </p>
            )}

            {data && (
              <>
                <section className="section">
                  <h2>학생</h2>
                  {data.students.length === 0 && <p className="muted">학생이 없습니다.</p>}
                  <ul className="list">
                    {data.students.map((s) => (
                      <li key={s.id} className="list-item">
                        <div>
                          <span className="list-item-title">{s.name}</span>
                          <span className="muted"> · {s.gradYear}년 졸업</span>
                          {s.isAdmin && <span className="badge">관리자</span>}
                        </div>
                        <span className={`status-badge status-${s.status}`}>
                          {STUDENT_STATUS_LABEL[s.status] || s.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="section">
                  <h2>대기 중인 초대 링크</h2>
                  {data.pendingInvitations.length === 0 && <p className="muted">대기 중인 초대 링크가 없습니다.</p>}
                  <ul className="list">
                    {data.pendingInvitations.map((inv) => (
                      <li key={inv.id} className="list-item">
                        <div>
                          <div className="list-item-title">
                            초대 #{inv.id} {inv.inviterName ? `· ${inv.inviterName}` : ''}
                          </div>
                          <div className="list-item-meta">
                            {inv.isRejected ? '거부됨' : '대기 중'}
                          </div>
                        </div>
                        <div className="row-actions">
                          <button className="btn small" onClick={() => copyLink(`/invitation?id=${inv.id}`)}>링크 복사</button>
                          <button className="btn small danger" onClick={() => invalidate(inv.id)}>무효화</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="section">
                  <h2>선생님</h2>
                  {data.teachers.length === 0 && <p className="muted">선생님이 없습니다.</p>}
                  <ul className="list">
                    {data.teachers.map((t) => (
                      <li key={t.id} className="list-item">
                        <div>
                          <span className="list-item-title">{t.name}</span>
                          <span className="muted"> · {t.subject || '과목 없음'}</span>
                        </div>
                        <span className="muted">{t.joined ? '가입됨' : '미가입'}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </>
            )}
          </>
        )}
      </div>
    </Common>
  );
}
