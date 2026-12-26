import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Common from '../src/components/common';
import { useUser } from '../src/useUser';
import { enablePush } from '../src/push';
import { apiFetch, setCsrfToken } from '../src/api';

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, loading } = useUser();
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', next2: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [withdrawBusy, setWithdrawBusy] = useState(false);

  useEffect(() => { if (!loading && !user) navigate('/login', { replace: true }); }, [loading, user, navigate]);

  const loadMe = async () => {
    try { setMe(await apiFetch('/api/me')); }
    catch (err) { setError(err.message); }
  };

  useEffect(() => { if (user) loadMe(); }, [user]);

  const handlePhoto = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('image', file);
    setUploading(true); setMessage(''); setError('');
    try {
      const data = await apiFetch('/api/me/photo', { method: 'POST', body: form });
      setMe((prev) => ({ ...prev, photo: data.photo }));
      window.dispatchEvent(new Event('profile-updated'));
      setMessage('프로필 사진이 변경되었습니다.');
    } catch (err) { setError(err.message); }
    finally { setUploading(false); }
  };

  const handleEnablePush = async () => {
    setError(''); setMessage('');
    const ok = await enablePush();
    if (ok) setMessage('알림이 설정되었습니다.');
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setError(''); setMessage('');
    if (pw.next !== pw.next2) return setError('새 비밀번호가 일치하지 않습니다.');
    setPwBusy(true);
    try {
      const data = await apiFetch('/api/auth/password/change', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next })
      });
      setCsrfToken(data.csrf || '');
      setPw({ current: '', next: '', next2: '' });
      setMessage('비밀번호가 변경되었습니다. 다른 기기 세션은 만료됩니다.');
    } catch (err) { setError(err.message); }
    finally { setPwBusy(false); }
  };

  const withdraw = async () => {
    setError(''); setMessage('');
    try {
      const preview = await apiFetch('/api/me/withdraw-preview');
      let deleteSchool = false;
      if (preview.isLastStudent) {
        const choice = window.prompt(
          `마지막 학생입니다. 학교 "${preview.schoolName}" 처리 방법을 선택하세요.\n` +
          `학교 유지: KEEP 입력\n학교 삭제(되돌릴 수 없음): DELETE 입력`,
          'KEEP'
        );
        if (choice === null) return;
        if (choice.trim().toUpperCase() === 'DELETE') {
          const ok = window.confirm('학교와 학교 데이터가 삭제됩니다. 되돌릴 수 없습니다. 정말 삭제할까요?');
          if (!ok) return;
          deleteSchool = true;
        } else if (choice.trim().toUpperCase() !== 'KEEP') {
          return setError('KEEP 또는 DELETE를 입력해 주세요.');
        }
      } else {
        const ok = window.confirm('정말 탈퇴하시겠습니까?');
        if (!ok) return;
      }
      setWithdrawBusy(true);
      await apiFetch('/api/me/withdraw', { method: 'POST', body: JSON.stringify({ deleteSchool }) });
      setCsrfToken('');
      window.location.href = '/login';
    } catch (err) { setError(err.message); }
    finally { setWithdrawBusy(false); }
  };

  const deleteTeacher = async () => {
    if (!window.confirm('선생님 계정을 삭제하시겠습니까? 학교와 편지는 유지됩니다.')) return;
    setError(''); setMessage('');
    try {
      await apiFetch('/api/me/teacher-account', { method: 'DELETE' });
      setCsrfToken('');
      window.location.href = '/login';
    } catch (err) { setError(err.message); }
  };

  if (loading || !user) return null;

  return (
    <Common user={user}>
      <div className="page">
        <div>
          <h1 className="page-title">내 정보</h1>
          <p className="muted" style={{ marginTop: 6 }}>프로필, 비밀번호, 알림을 관리합니다.</p>
        </div>
        {error && <p className="error-text">{error}</p>}
        {message && <p className="success-text">{message}</p>}

        {me && (
          <>
            <section className="card profile-card">
              {me.photo ? <img className="profile-photo" src={`data:image/webp;base64,${me.photo}`} alt="프로필 사진" /> : <div className="profile-photo placeholder">{me.name?.slice(0, 1) || '?'}</div>}
              <div className="profile-info">
                <div className="profile-name">{me.name}</div>
                <div className="profile-role">{me.role === 'TEACHER' ? '선생님' : '학생'}</div>
                <div className="profile-meta">학교: {me.schoolName}</div>
                {me.role === 'STUDENT' && <div className="profile-meta">졸업년도: {me.gradYear}</div>}
                {me.role === 'TEACHER' && <div className="profile-meta">담당 과목: {me.subject}</div>}
                {me.isAdmin && <div className="profile-meta">학교 관리자</div>}
              </div>
            </section>

            <section className="section">
              <h2>프로필 사진 변경</h2>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handlePhoto} disabled={uploading} />
              {uploading && <span className="muted"> 업로드 중...</span>}
            </section>

            {me.role === 'STUDENT' && (
              <section className="section card">
                <h2>비밀번호 변경</h2>
                <form onSubmit={changePassword} className="form">
                  <input className="input" type="password" autoComplete="current-password" placeholder="현재 비밀번호" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
                  <input className="input" type="password" autoComplete="new-password" placeholder="새 비밀번호 (8자 이상, 문자·숫자·특수문자 포함)" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required />
                  <input className="input" type="password" autoComplete="new-password" placeholder="새 비밀번호 확인" value={pw.next2} onChange={(e) => setPw({ ...pw, next2: e.target.value })} required />
                  <button className="btn" type="submit" disabled={pwBusy}>{pwBusy ? '변경 중...' : '비밀번호 변경'}</button>
                </form>
              </section>
            )}

            <section className="section card">
              <h2>알림</h2>
              <p className="muted">편지를 받으면 웹 푸시 알림을 보내드립니다.</p>
              <button className="btn" onClick={handleEnablePush}>알림 켜기 / 다시 설정</button>
            </section>

            <section className="section card">
              <h2>계정</h2>
              {me.role === 'STUDENT' ? (
                <>
                  <p className="muted">탈퇴 시 이 계정의 푸시 구독과 미사용 링크가 무효화됩니다. 마지막 학생이면 학교 유지/삭제를 선택할 수 있습니다.</p>
                  <button className="btn danger" onClick={withdraw} disabled={withdrawBusy}>{withdrawBusy ? '처리 중...' : '탈퇴'}</button>
                </>
              ) : (
                <>
                  <p className="muted">선생님 계정만 삭제됩니다. 학교와 편지는 유지됩니다.</p>
                  <button className="btn danger" onClick={deleteTeacher}>선생님 계정 삭제</button>
                </>
              )}
            </section>
          </>
        )}
      </div>
    </Common>
  );
}
