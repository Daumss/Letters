import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Common from '../src/components/common';
import { useUser } from '../src/useUser';
import { apiFetch } from '../src/api';

const STUDENT_STATUS_LABEL = { NOT_INVITED: '초대 안 됨', INVITED: '초대됨 (미접속)', REJECTED: '거절함', JOINED: '가입됨' };

export default function PeoplePage() {
  const navigate = useNavigate();
  const { user, loading } = useUser();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [createdLink, setCreatedLink] = useState('');

  useEffect(() => { if (!loading && !user) navigate('/login', { replace: true }); }, [loading, user, navigate]);

  const load = async () => {
    try { setData(await apiFetch('/api/people')); }
    catch (err) { setError(err.message); }
  };

  useEffect(() => { if (user) load(); }, [user]);

  const shareLink = async (url, title) => {
    setCreatedLink(url);
    if (navigator.share) {
      try { await navigator.share({ title: title || 'Letters 가입 링크', url }); return; } catch {}
    }
    try { await navigator.clipboard.writeText(url); setError(''); }
    catch { window.prompt('아래 링크를 복사해 주세요.', url); }
  };

  const createInvitation = async (role, targetId) => {
    setError('');
    try {
      const json = await apiFetch('/api/people/invitations', { method: 'POST', body: JSON.stringify({ role, targetId }) });
      await shareLink(json.url || `${window.location.origin}${json.path}`, 'Letters 가입 링크');
      load();
    } catch (err) { setError(err.message); }
  };

  const invalidate = async (id) => {
    if (!window.confirm('이 링크를 무효화하시겠습니까?')) return;
    setError('');
    try {
      await apiFetch(`/api/people/invitations/${id}`, { method: 'DELETE' });
      load();
    } catch (err) { setError(err.message); }
  };

  if (loading || !user) return null;

  return (
    <Common user={user}>
      <div className="page">
        <div>
          <h1 className="page-title">사람 목록</h1>
          <p className="muted" style={{ marginTop: 6 }}>미리 등록된 사람별 가입 링크를 만들고 상태를 확인합니다.</p>
        </div>
        {error && <p className="error-text">{error}</p>}
        {createdLink && <p className="muted">링크(한 번만 표시): <a href={createdLink} target="_blank" rel="noreferrer">{createdLink}</a></p>}

        {user.role === 'TEACHER' ? (
          <p className="muted">선생님은 사람 목록을 볼 수 없습니다.</p>
        ) : (
          <>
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
                        <div className="row-actions">
                          <span className={`status-badge status-${s.status}`}>{STUDENT_STATUS_LABEL[s.status] || s.status}</span>
                          {s.status !== 'JOINED' && <button className="btn small" onClick={() => createInvitation('STUDENT', s.id)}>가입 링크</button>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>

                <section className="section">
                  <h2>대기 중인 링크</h2>
                  {data.pendingInvitations.length === 0 && <p className="muted">대기 중인 링크가 없습니다.</p>}
                  <ul className="list">
                    {data.pendingInvitations.map((inv) => (
                      <li key={inv.id} className="list-item">
                        <div>
                          <div className="list-item-title">#{inv.id} {inv.inviterName ? `· ${inv.inviterName}` : ''} {inv.purpose === 'password_reset' ? '(비밀번호 변경)' : inv.purpose === 'onboard' ? '(가입)' : '(초대)'}</div>
                          <div className="list-item-meta">{inv.targetStudentName ? `대상 학생: ${inv.targetStudentName} · ` : inv.targetTeacherName ? `대상 선생님: ${inv.targetTeacherName} · ` : ''}만료: {new Date(inv.expiresAt).toLocaleString('ko-KR')}</div>
                        </div>
                        <div className="row-actions">
                          <button className="btn small danger" onClick={() => invalidate(inv.id)}>무효화</button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <p className="muted small">링크 원문은 생성 시 한 번만 표시됩니다. 분실 시 새 링크를 만드세요.</p>
                </section>

                <section className="section">
                  <h2>선생님</h2>
                  {data.teachers.length === 0 && <p className="muted">선생님이 없습니다.</p>}
                  <ul className="list">
                    {data.teachers.map((t) => (
                      <li key={t.id} className="list-item">
                        <div><span className="list-item-title">{t.name}</span><span className="muted"> · {t.subject || '과목 없음'}</span></div>
                        <div className="row-actions">
                          <span className="muted">{t.joined ? '가입됨' : '미가입'}</span>
                          {!t.joined && <button className="btn small" onClick={() => createInvitation('TEACHER', t.id)}>가입 링크</button>}
                        </div>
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
