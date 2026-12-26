import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Common from '../src/components/common';
import { useUser } from '../src/useUser';
import { apiFetch } from '../src/api';

function withSchoolId(path, schoolId) {
  if (!schoolId) return path;
  const sep = path.includes('?') ? '&' : '?';
  return `${path}${sep}schoolId=${encodeURIComponent(schoolId)}`;
}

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

function HeatmapPopover({ anchor, title, subtitle, lines }) {
  const contentKey = lines.join('\u0001');
  const ref = React.useRef(null);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || !anchor) return;
    const margin = 8;
    const rect = el.getBoundingClientRect();
    let left = anchor.x;
    let top = anchor.y + anchor.height + 8;
    if (top + rect.height > window.innerHeight - margin) top = anchor.y - rect.height - 8;
    if (top < margin) top = anchor.y + anchor.height + 8;
    left = Math.max(margin, Math.min(left, window.innerWidth - rect.width - margin));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.opacity = '1';
  }, [anchor, contentKey]);

  return (
    <div ref={ref} className="heatmap-popover" role="tooltip" style={{ left: 0, top: 0, opacity: 0 }}>
      <div className="heatmap-popover-title">{title}</div>
      {subtitle && <div className="heatmap-popover-sub">{subtitle}</div>}
      {lines.map((line, index) => <div className="heatmap-popover-line" key={`${line}-${index}`}>{line}</div>)}
    </div>
  );
}

export default function AdminPage() {
  const navigate = useNavigate();
  const { user, loading } = useUser();
  const [schools, setSchools] = useState([]);
  const [schoolId, setSchoolId] = useState('');
  const [heatmap, setHeatmap] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [selected, setSelected] = useState(null);
  const [letters, setLetters] = useState(null);
  const [lettersError, setLettersError] = useState('');
  const [preRole, setPreRole] = useState('STUDENT');
  const [preName, setPreName] = useState('');
  const [preGradYear, setPreGradYear] = useState('');
  const [preSubject, setPreSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [popover, setPopover] = useState(null);
  const [notifyTitle, setNotifyTitle] = useState('');
  const [notifyBody, setNotifyBody] = useState('');
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [resetLink, setResetLink] = useState('');
  const [onboardLink, setOnboardLink] = useState('');

  useEffect(() => { if (!loading && !user) navigate('/login', { replace: true }); }, [loading, user, navigate]);

  useEffect(() => {
    if (!user?.isGlobalAdmin) return;
    (async () => {
      try {
        const list = await apiFetch('/api/admin/schools');
        setSchools(list);
        if (!schoolId && list.length) setSchoolId(String(list[0].id));
      } catch (err) { setError(err.message); }
    })();
  }, [user]);

  const activeSchoolId = user?.isGlobalAdmin ? schoolId : '';

  const loadHeatmap = async (sid = activeSchoolId) => {
    try { setHeatmap(await apiFetch(withSchoolId('/api/admin/heatmap', sid))); }
    catch (err) { setError(err.message); }
  };

  useEffect(() => {
    if (!(user?.isAdmin || user?.isGlobalAdmin)) return;
    if (user?.isGlobalAdmin && !activeSchoolId) return;
    loadHeatmap(activeSchoolId);
  }, [user, activeSchoolId]);

  useEffect(() => {
    if (!popover) return;
    const onKey = (event) => { if (event.key === 'Escape') setPopover(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [popover]);

  const showHeatmapPopover = (event, payload) => {
    if (event.type === 'mouseenter' && !window.matchMedia('(hover: hover)').matches) return;
    if (event.type === 'focus' && !event.target.matches(':focus-visible')) return;
    const rect = event.currentTarget.getBoundingClientRect();
    setPopover({ ...payload, anchor: { x: rect.left, y: rect.top, width: rect.width, height: rect.height } });
  };
  const hideHeatmapPopover = () => setPopover(null);

  const openPerson = async (person) => {
    setSelected(person); setLetters(null); setLettersError(''); setResetLink(''); setOnboardLink('');
    try { setLetters(await apiFetch(withSchoolId(`/api/admin/people/${person.role}/${person.id}/letters`, activeSchoolId))); }
    catch (err) { setLettersError(err.message); }
  };

  const toggleAdmin = async (student) => {
    setError(''); setMessage('');
    try {
      const data = await apiFetch('/api/admin/admins', { method: 'POST', body: JSON.stringify({ studentId: student.id, isAdmin: !student.isAdmin, schoolId: activeSchoolId || undefined }) });
      setMessage(`${data.name} 관리자 권한: ${data.is_admin ? 'ON' : 'OFF'}`);
      loadHeatmap(activeSchoolId);
    } catch (err) { setError(err.message); }
  };

  const shareOrCopyLink = async (url, okMessage) => {
    setResetLink(url);
    if (navigator.share) {
      try { await navigator.share({ title: 'Letters', url }); setMessage(okMessage); return; } catch {}
    }
    try { await navigator.clipboard.writeText(url); setMessage(`${okMessage} (복사됨)`); }
    catch { setMessage(`${okMessage} (아래 링크 복사)`); }
  };

  const createResetLink = async (studentId) => {
    setError(''); setMessage(''); setResetLink('');
    try {
      const data = await apiFetch('/api/admin/password-reset-links', { method: 'POST', body: JSON.stringify({ studentId, schoolId: activeSchoolId || undefined }) });
      const url = data.url || `${window.location.origin}${data.path}`;
      await shareOrCopyLink(url, '비밀번호 변경 링크를 만들었습니다. 한 번만 표시됩니다.');
    } catch (err) { setError(err.message); }
  };

  const createOnboardLink = async (role, targetId) => {
    setError(''); setMessage(''); setOnboardLink('');
    try {
      const data = await apiFetch('/api/admin/onboard-links', { method: 'POST', body: JSON.stringify({ role, targetId, schoolId: activeSchoolId || undefined }) });
      const url = data.url || `${window.location.origin}${data.path}`;
      setOnboardLink(url);
      if (navigator.share) {
        try { await navigator.share({ title: 'Letters 가입 링크', url }); setMessage('가입 링크를 만들었습니다. 한 번만 표시됩니다.'); return; } catch {}
      }
      try { await navigator.clipboard.writeText(url); setMessage('가입 링크를 복사했습니다. 한 번만 표시됩니다.'); }
      catch { setMessage('가입 링크가 생성되었습니다. 아래 링크를 복사하세요.'); }
    } catch (err) { setError(err.message); }
  };

  const submitPreadd = async (e) => {
    e.preventDefault();
    setError(''); setMessage(''); setBusy(true);
    try {
      const body = { role: preRole, name: preName.trim() };
      if (preRole === 'STUDENT') body.gradYear = Number(preGradYear);
      else body.subject = preSubject.trim() || null;
      if (activeSchoolId) body.schoolId = Number(activeSchoolId);
      const data = await apiFetch('/api/admin/preadd', { method: 'POST', body: JSON.stringify(body) });
      setMessage(`${data.name} 추가됨`);
      setPreName(''); setPreGradYear(''); setPreSubject('');
      loadHeatmap(activeSchoolId);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  const uploadIcon = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setError(''); setMessage('');
    const form = new FormData();
    form.append('image', file);
    if (activeSchoolId) form.append('schoolId', String(activeSchoolId));
    try {
      await apiFetch('/api/admin/school/icon', { method: 'POST', body: form });
      window.dispatchEvent(new Event('school-icon-updated'));
      setMessage('학교 아이콘이 변경되었습니다.');
    } catch (err) { setError(err.message); }
  };

  const sendNotify = async (e) => {
    e.preventDefault();
    setError(''); setMessage(''); setNotifyBusy(true);
    try {
      const data = await apiFetch('/api/admin/notify', { method: 'POST', body: JSON.stringify({ title: notifyTitle.trim(), body: notifyBody.trim(), schoolId: activeSchoolId || undefined }) });
      setMessage(`학생 ${data.studentCount}명에게 알림 전송 완료 (구독 ${data.sent}건)`);
      setNotifyTitle(''); setNotifyBody('');
    } catch (err) { setError(err.message); }
    finally { setNotifyBusy(false); }
  };

  if (loading || !user) return null;
  if (!user.isAdmin && !user.isGlobalAdmin) {
    return <Common user={user}><div className="page"><p className="error-text">관리자만 접근할 수 있습니다.</p></div></Common>;
  }

  return (
    <Common user={user}>
      <div className="page">
        <div>
          <h1 className="page-title">학교 관리</h1>
          <p className="muted" style={{ marginTop: 6 }}>전역 관리자: {user.isGlobalAdmin ? '예' : '아니오'} · 현재 학교: {heatmap?.school?.name || user.schoolName || '-'}{user.isGlobalAdmin && activeSchoolId ? ` (#${activeSchoolId})` : ''}</p>
        </div>
        {error && <p className="error-text">{error}</p>}
        {message && <p className="success-text">{message}</p>}

        {user.isGlobalAdmin && (
          <section className="section card">
            <h2>대상 학교</h2>
            <label className="field">
              <span className="field-label">학교 선택</span>
              <select className="input" value={schoolId} onChange={(e) => { setSchoolId(e.target.value); setSelected(null); setLetters(null); setResetLink(''); }}>
                {schools.map((s) => <option key={s.id} value={String(s.id)}>{s.name}</option>)}
              </select>
            </label>
            <p className="muted small">전역 관리자: 선택한 학교의 관리 데이터 조회/작업.</p>
          </section>
        )}

        <section className="section card">
          <h2>학교 설정</h2>
          <div className="field">
            <span className="field-label">학교 아이콘 업로드</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={uploadIcon} />
            <p className="muted small">업로드 시 webp로 변환되어 DB에 저장됩니다.</p>
          </div>
        </section>

        <section className="section card">
          <h2>학생 전체 알림 보내기</h2>
          <form onSubmit={sendNotify} className="form">
            <label className="field"><span className="field-label">제목</span><input className="input" value={notifyTitle} onChange={(e) => setNotifyTitle(e.target.value)} placeholder="알림 제목 (선택)" /></label>
            <label className="field"><span className="field-label">내용</span><input className="input" value={notifyBody} onChange={(e) => setNotifyBody(e.target.value)} placeholder="학생에게 보낼 알림 내용" /></label>
            <button className="btn primary" type="submit" disabled={notifyBusy}>{notifyBusy ? '전송 중...' : '알림 보내기'}</button>
          </form>
        </section>

        <section className="section card">
          <h2>사람 미리 추가</h2>
          <form onSubmit={submitPreadd} className="form">
            <label className="field"><span className="field-label">역할</span>
              <select className="input" value={preRole} onChange={(e) => setPreRole(e.target.value)}>
                <option value="STUDENT">학생</option><option value="TEACHER">선생님</option>
              </select>
            </label>
            <label className="field"><span className="field-label">이름</span><input className="input" value={preName} onChange={(e) => setPreName(e.target.value)} required /></label>
            {preRole === 'STUDENT' ? (
              <label className="field"><span className="field-label">졸업년도</span><input className="input" type="number" value={preGradYear} onChange={(e) => setPreGradYear(e.target.value)} required /></label>
            ) : (
              <label className="field"><span className="field-label">과목</span><input className="input" value={preSubject} onChange={(e) => setPreSubject(e.target.value)} /></label>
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
                const popover = {
                  role: 'STUDENT',
                  id: s.id,
                  title: s.name,
                  subtitle: `${s.gradYear}학년 · ${meta.label}`,
                  lines: [`상태: ${meta.label}`, `작성한 편지: ${s.letterCount}개`]
                };
                return (
                  <button
                    key={`s-${s.id}`}
                    className="heatmap-cell"
                    style={style}
                    aria-label={`${s.name} (${s.gradYear}) - ${meta.label} / 편지 ${s.letterCount}개`}
                    onMouseEnter={(event) => showHeatmapPopover(event, popover)}
                    onMouseLeave={hideHeatmapPopover}
                    onFocus={(event) => showHeatmapPopover(event, popover)}
                    onBlur={hideHeatmapPopover}
                    onClick={() => openPerson({ role: 'STUDENT', id: s.id, name: s.name })}
                  >
                    <span className="heatmap-name">{s.name}</span>
                    <span className="heatmap-meta">{s.gradYear}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="legend">{Object.entries(STUDENT_STATUS).map(([k, v]) => <span key={k} className="legend-item"><span className="legend-dot" style={{ backgroundColor: v.color }} />{v.label}</span>)}</div>
        </section>

        <section className="section">
          <h2>선생님 히트맵</h2>
          {heatmap && (
            <div className="heatmap-grid">
              {heatmap.teachers.map((t) => {
                const { meta, style } = statusStyle(TEACHER_STATUS, t.status);
                const popover = {
                  role: 'TEACHER',
                  id: t.id,
                  title: t.name,
                  subtitle: `${t.subject || '과목 없음'} · ${meta.label}`,
                  lines: [`상태: ${meta.label}`, `받은 편지: ${t.receivedCount}개`, `보낸 답장: ${t.replyCount}개`]
                };
                return (
                  <button
                    key={`t-${t.id}`}
                    className="heatmap-cell"
                    style={style}
                    aria-label={`${t.name} (${t.subject || '-'}) - ${meta.label} / 받은 ${t.receivedCount}`}
                    onMouseEnter={(event) => showHeatmapPopover(event, popover)}
                    onMouseLeave={hideHeatmapPopover}
                    onFocus={(event) => showHeatmapPopover(event, popover)}
                    onBlur={hideHeatmapPopover}
                    onClick={() => openPerson({ role: 'TEACHER', id: t.id, name: t.name })}
                  >
                    <span className="heatmap-name">{t.name}</span>
                    <span className="heatmap-meta">{t.subject || '-'}</span>
                  </button>
                );
              })}
            </div>
          )}
          <div className="legend">{Object.entries(TEACHER_STATUS).map(([k, v]) => <span key={k} className="legend-item"><span className="legend-dot" style={{ backgroundColor: v.color }} />{v.label}</span>)}</div>
        </section>

        {selected && (
          <section className="section card">
            <h2>선택한 사람: {selected.name}</h2>
            <p className="muted">{selected.role === 'STUDENT' ? '학생' : '선생님'} #{selected.id}</p>
            {selected.role === 'STUDENT' && heatmap && (() => {
              const s = heatmap.students.find((x) => x.id === selected.id);
              if (!s) return null;
              return (
                <div className="action-row">
                  <button className="btn" onClick={() => toggleAdmin(s)}>{s.isAdmin ? '관리자 해제' : '관리자 지정'}</button>
                  <button className="btn" onClick={() => createResetLink(s.id)}>비밀번호 변경 링크 만들기</button>
                  <button className="btn" onClick={() => createOnboardLink('STUDENT', s.id)}>가입 링크 만들기</button>
                  <span className="muted">현재: {s.isAdmin ? '관리자' : '일반'}</span>
                </div>
              );
            })()}
            {selected.role === 'TEACHER' && (
              <div className="action-row">
                <button className="btn" onClick={() => createOnboardLink('TEACHER', selected.id)}>가입 링크 만들기</button>
              </div>
            )}
            {resetLink && <p className="muted">비밀번호 변경 링크(한 번만 표시): <a href={resetLink} target="_blank" rel="noreferrer">{resetLink}</a></p>}
            {onboardLink && <p className="muted">가입 링크(한 번만 표시): <a href={onboardLink} target="_blank" rel="noreferrer">{onboardLink}</a></p>}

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
            <button className="btn small" onClick={() => { setSelected(null); setLetters(null); setResetLink(''); }}>닫기</button>
          </section>
        )}

        {popover && (
          <HeatmapPopover
            key={`${popover.role}-${popover.id}`}
            anchor={popover.anchor}
            title={popover.title}
            subtitle={popover.subtitle}
            lines={popover.lines}
          />
        )}
      </div>
    </Common>
  );
}
