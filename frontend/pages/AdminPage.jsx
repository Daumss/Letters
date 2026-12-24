import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Common from '../src/components/common';
import { useUser } from '../src/useUser';

const STUDENT_STATUS = {
  NOT_INVITED: { label: '미초대', color: '#9ca3af' },
  INVITED: { label: '초대됨', color: '#f59e0b' },
  REJECTED: { label: '거절', color: '#ef4444' },
  JOINED_NOT_WRITTEN: { label: '가입/미작성', color: '#60a5fa' },
  WRITTEN: { label: '작성함', color: '#22c55e' }
};

const TEACHER_STATUS = {
  NOT_INVITED: { label: '미가입', color: '#9ca3af' },
  JOINED: { label: '가입', color: '#60a5fa' },
  RECEIVED: { label: '수신있음', color: '#22c55e' }
};

function statusStyle(statusMap, status) {
  const meta = statusMap[status] || { label: status, color: '#9ca3af' };
  return { meta, style: { backgroundColor: meta.color } };
}

export default function AdminPage() {
  const navigate = useNavigate();
  const { user, loading } = useUser();
  const [heatmap, setHeatmap] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(null); // {role,id,name}
  const [letters, setLetters] = useState(null);
  const [lettersError, setLettersError] = useState('');
  const [preRole, setPreRole] = useState('STUDENT');
  const [preName, setPreName] = useState('');
  const [preGradYear, setPreGradYear] = useState('');
  const [preSubject, setPreSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyBody, setNotifyBody] = useState('');
  const [notifyBusy, setNotifyBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate('/login', { replace: true });
  }, [loading, user, navigate]);

  const loadHeatmap = async () => {
    try {
      const res = await fetch('/api/admin/heatmap', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '히트맵 조회 실패');
      setHeatmap(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (user?.isAdmin) loadHeatmap();
  }, [user]);

  const openPerson = async (person) => {
    setSelected(person);
    setLetters(null);
    setLettersError('');
    try {
      const res = await fetch(`/api/admin/people/${person.role}/${person.id}/letters`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '편지 목록 조회 실패');
      setLetters(data);
    } catch (err) {
      setLettersError(err.message);
    }
  };

  const toggleAdmin = async (student) => {
    setError(''); setMessage('');
    try {
      const res = await fetch('/api/admin/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ studentId: student.id, isAdmin: !student.isAdmin })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '관리자 지정 실패');
      setMessage(`${data.name} 관리자 권한: ${data.is_admin ? 'ON' : 'OFF'}`);
      loadHeatmap();
    } catch (err) {
      setError(err.message);
    }
  };

  const submitPreadd = async (e) => {
    e.preventDefault();
    setError(''); setMessage(''); setBusy(true);
    try {
      const body = { role: preRole, name: preName.trim() };
      if (preRole === 'STUDENT') body.gradYear = Number(preGradYear);
      else body.subject = preSubject.trim() || null;
      const res = await fetch('/api/admin/preadd', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '미리 추가 실패');
      setMessage(`${data.name} 추가됨`);
      setPreName(''); setPreGradYear(''); setPreSubject('');
      loadHeatmap();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const uploadIcon = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setMessage('');
    const form = new FormData();
    form.append('image', file);
    try {
      const res = await fetch('/api/admin/school/icon', {
        method: 'POST',
        credentials: 'include',
        body: form
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '아이콘 업로드 실패');
      window.dispatchEvent(new Event('school-icon-updated'));
      setMessage('학교 아이콘이 변경되었습니다.');
    } catch (err) {
      setError(err.message);
    }
  };

  const sendNotify = async (e) => {
    e.preventDefault();
    setError(''); setMessage(''); setNotifyBusy(true);
    try {
      const res = await fetch('/api/admin/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ title: notifyTitle.trim(), body: notifyBody.trim() })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '알림 전송 실패');
      setMessage(`학생 ${data.studentCount}명에게 알림 전송 완료 (구독 ${data.sent}건)`);
      setNotifyTitle(''); setNotifyBody('');
    } catch (err) {
      setError(err.message);
    } finally {
      setNotifyBusy(false);
    }
  };

  if (loading || !user) return null;
  if (!user.isAdmin) {
    return (
      <Common user={user}>
        <div className="page"><p className="error-text">관리자만 접근할 수 있습니다.</p></div>
      </Common>
    );
  }

  return (
    <Common user={user}>
      <div className="page">
        <h1 className="page-title">학교 관리</h1>
        {error && <p className="error-text">{error}</p>}
        {message && <p className="success-text">{message}</p>}

        <section className="section card">
          <h2>학교 설정</h2>
          <div className="field">
            <span className="field-label">학교 아이콘 업로드</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={uploadIcon} />
            <p className="muted small">업로드 시 webp로 변환되어 DB에 저장됩니다.</p>
          </div>
          <div className="field">
            <span className="field-label">학교 관리자 설정 (adminSettings)</span>
            <pre className="admin-settings">{user.adminSettings ? JSON.stringify(user.adminSettings, null, 2) : '(없음)'}</pre>
            <p className="muted small">현재는 표시 전용 슬롯입니다.</p>
          </div>
        </section>

        <section className="section card">
          <h2>학생 전체 알림 보내기</h2>
          <form onSubmit={sendNotify} className="form">
            <label className="field">
              <span className="field-label">제목</span>
              <input className="input" value={notifyTitle} onChange={(e) => setNotifyTitle(e.target.value)} placeholder="알림 제목 (선택)" />
            </label>
            <label className="field">
              <span className="field-label">내용</span>
              <input className="input" value={notifyBody} onChange={(e) => setNotifyBody(e.target.value)} placeholder="학생에게 보낼 알림 내용" />
            </label>
            <button className="btn primary" type="submit" disabled={notifyBusy}>
              {notifyBusy ? '전송 중...' : '알림 보내기'}
            </button>
            <p className="muted small">이 학교 학생 중 알림을 켠 기기에 웹 푸시로 전송됩니다.</p>
          </form>
        </section>

        <section className="section card">
          <h2>사람 미리 추가</h2>
          <form onSubmit={submitPreadd} className="form">
            <label className="field">
              <span className="field-label">역할</span>
              <select className="input" value={preRole} onChange={(e) => setPreRole(e.target.value)}>
                <option value="STUDENT">학생</option>
                <option value="TEACHER">선생님</option>
              </select>
            </label>
            <label className="field">
              <span className="field-label">이름</span>
              <input className="input" value={preName} onChange={(e) => setPreName(e.target.value)} required />
            </label>
            {preRole === 'STUDENT' ? (
              <label className="field">
                <span className="field-label">졸업년도</span>
                <input className="input" type="number" value={preGradYear} onChange={(e) => setPreGradYear(e.target.value)} required />
              </label>
            ) : (
              <label className="field">
                <span className="field-label">과목</span>
                <input className="input" value={preSubject} onChange={(e) => setPreSubject(e.target.value)} />
              </label>
            )}
            <button className="btn primary" type="submit" disabled={busy}>{busy ? '추가 중...' : '추가'}</button>
          </form>
        </section>

        <section className="section">
          <h2>학생 히트맵</h2>
          {!heatmap && !error && <p className="muted">불러오는 중...</p>}
          {heatmap && (
            <div className="heatmap-grid">
              {heatmap.students.map((s) => {
                const { meta, style } = statusStyle(STUDENT_STATUS, s.status);
                return (
                  <button
                    key={`s-${s.id}`}
                    className="heatmap-cell"
                    style={style}
                    onClick={() => openPerson({ role: 'STUDENT', id: s.id, name: s.name })}
                    title={`${s.name} (${s.gradYear}) - ${meta.label} / 편지 ${s.letterCount}개`}
                  >
                    <span className="heatmap-name">{s.name}</span>
                    <span className="heatmap-meta">{s.gradYear}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="legend">
            {Object.entries(STUDENT_STATUS).map(([k, v]) => (
              <span key={k} className="legend-item"><span className="legend-dot" style={{ backgroundColor: v.color }} />{v.label}</span>
            ))}
          </div>
        </section>

        <section className="section">
          <h2>선생님 히트맵</h2>
          {heatmap && (
            <div className="heatmap-grid">
              {heatmap.teachers.map((t) => {
                const { meta, style } = statusStyle(TEACHER_STATUS, t.status);
                return (
                  <button
                    key={`t-${t.id}`}
                    className="heatmap-cell"
                    style={style}
                    onClick={() => openPerson({ role: 'TEACHER', id: t.id, name: t.name })}
                    title={`${t.name} (${t.subject || '-'}) - ${meta.label} / 받은 ${t.receivedCount}`}
                  >
                    <span className="heatmap-name">{t.name}</span>
                    <span className="heatmap-meta">{t.subject || '-'}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="legend">
            {Object.entries(TEACHER_STATUS).map(([k, v]) => (
              <span key={k} className="legend-item"><span className="legend-dot" style={{ backgroundColor: v.color }} />{v.label}</span>
            ))}
          </div>
        </section>

        {selected && (
          <section className="section card">
            <h2>선택한 사람: {selected.name}</h2>
            <p className="muted">{selected.role === 'STUDENT' ? '학생' : '선생님'} #{selected.id}</p>
            {selected.role === 'STUDENT' && heatmap && (
              (() => {
                const s = heatmap.students.find((x) => x.id === selected.id);
                if (!s) return null;
                return (
                  <div className="action-row">
                    <button className="btn" onClick={() => toggleAdmin(s)}>
                      {s.isAdmin ? '관리자 해제' : '관리자 지정'}
                    </button>
                    <span className="muted">현재: {s.isAdmin ? '관리자' : '일반'}</span>
                  </div>
                );
              })()
            )}
            <h3>작성한 편지</h3>
            {lettersError && <p className="error-text">{lettersError}</p>}
            {!letters && !lettersError && <p className="muted">불러오는 중...</p>}
            {letters && letters.length === 0 && <p className="muted">작성한 편지가 없습니다.</p>}
            {letters && letters.length > 0 && (
              <ul className="list">
                {letters.map((l) => (
                  <li key={l.id} className="list-item clickable" onClick={() => navigate(`/letters/${l.id}`)}>
                    <div className="list-item-title">{l.title || '(제목 없음)'}</div>
                    <div className="list-item-meta">{new Date(l.created_at).toLocaleString('ko-KR')}</div>
                  </li>
                ))}
              </ul>
            )}
            <button className="btn small" onClick={() => { setSelected(null); setLetters(null); }}>닫기</button>
          </section>
        )}
      </div>
    </Common>
  );
}
