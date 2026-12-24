import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Common from '../src/components/common';
import { useUser } from '../src/useUser';
import { enablePush } from '../src/push';

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, loading } = useUser();
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!loading && !user) navigate('/login', { replace: true });
  }, [loading, user, navigate]);

  const loadMe = async () => {
    try {
      const res = await fetch('/api/me', { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '내 정보를 불러오지 못했습니다.');
      setMe(data);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (user) loadMe();
  }, [user]);

  const handlePhoto = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('image', file);
    setUploading(true);
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/me/photo', {
        method: 'POST',
        credentials: 'include',
        body: form
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '사진 업로드 실패');
      setMe((prev) => ({ ...prev, photo: data.photo }));
      window.dispatchEvent(new Event('profile-updated'));
      setMessage('프로필 사진이 변경되었습니다.');
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const handleInvalidate = async (id) => {
    if (!window.confirm('초대 링크를 무효화하시겠습니까? 이 링크로는 더 이상 가입할 수 없습니다.')) return;
    setError('');
    setMessage('');
    try {
      const res = await fetch(`/api/people/invitations/${id}`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '초대 링크 무효화 실패');
      setMe((prev) => ({ ...prev, activeInvitation: null }));
      setMessage('초대 링크를 무효화했습니다.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleEnablePush = async () => {
    setError('');
    setMessage('');
    const ok = await enablePush();
    if (ok) setMessage('알림이 설정되었습니다.');
  };

  if (loading || !user) return null;

  return (
    <Common user={user}>
      <div className="page">
        <h1 className="page-title">내 정보</h1>
        {error && <p className="error-text">{error}</p>}
        {message && <p className="success-text">{message}</p>}

        {me && (
          <>
            <section className="card profile-card">
              {me.photo ? (
                <img className="profile-photo" src={`data:image/webp;base64,${me.photo}`} alt="프로필 사진" />
              ) : (
                <div className="profile-photo placeholder">{me.name?.slice(0, 1) || '?'}</div>
              )}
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

            {me.activeInvitation && (
              <section className="section card">
                <h2>초대 링크</h2>
                <p className="muted">
                  <a href={`/invitation?id=${me.activeInvitation.id}`} target="_blank" rel="noreferrer">
                    /invitation?id={me.activeInvitation.id}
                  </a>
                </p>
                <button className="btn danger" onClick={() => handleInvalidate(me.activeInvitation.id)}>
                  초대 링크 무효화
                </button>
              </section>
            )}

            <section className="section card">
              <h2>알림</h2>
              <p className="muted">편지를 받으면 웹 푸시 알림을 보내드립니다.</p>
              <button className="btn" onClick={handleEnablePush}>알림 켜기 / 다시 설정</button>
            </section>
          </>
        )}
      </div>
    </Common>
  );
}
