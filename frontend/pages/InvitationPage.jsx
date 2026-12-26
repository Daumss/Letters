import React, { useEffect, useState } from 'react';
import { apiFetch, setCsrfToken } from '../src/api';

function getToken() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  return hash.get('token') || '';
}

export default function InvitationPage() {
  const token = getToken();
  const [invitation, setInvitation] = useState(null);
  const [terms, setTerms] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [name, setName] = useState('');
  const [gradYear, setGradYear] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [saving, setSaving] = useState(false);
  const [agree, setAgree] = useState(false);

  useEffect(() => {
    if (!token) {
      setErrorMsg('유효한 링크가 없습니다.');
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const data = await apiFetch('/api/invitations', {
          method: 'POST',
          body: JSON.stringify({ token })
        });
        setInvitation(data.invitation);
        setTerms(data.terms || '');
      } catch (err) {
        setErrorMsg(err.message);
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      if (invitation.purpose === 'password_reset') {
        if (password !== password2) return setErrorMsg('비밀번호가 일치하지 않습니다.');
        setSaving(true);
        await apiFetch('/api/invitations/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token, password })
        });
        alert('비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.');
        window.location.href = '/login';
        return;
      }

      if (invitation.purpose === 'onboard') {
        if (!agree) return setErrorMsg('약관에 동의해 주세요.');
        const body = { token };
        // pre-registered student with no password needs a password
        if (invitation.target_student_id && !invitation.target_student_terms) {
          if (password !== password2) return setErrorMsg('비밀번호가 일치하지 않습니다.');
          body.password = password;
        }
        setSaving(true);
        const data = await apiFetch('/api/invitations/accept', { method: 'POST', body: JSON.stringify(body) });
        setCsrfToken(data.csrf || '');
        window.location.href = '/home';
        return;
      }

      if (password !== password2) return setErrorMsg('비밀번호가 일치하지 않습니다.');
      setSaving(true);
      const data = await apiFetch('/api/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token, name, gradYear, password })
      });
      setCsrfToken(data.csrf || '');
      window.location.href = '/home';
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ padding: 20, textAlign: 'center' }}>불러오는 중...</div>;
  if (!invitation) return <div style={{ padding: 20, textAlign: 'center', color: 'red' }}>{errorMsg || '링크를 찾을 수 없습니다.'}</div>;

  const isReset = invitation.purpose === 'password_reset';
  const isOnboard = invitation.purpose === 'onboard';
  const isStudentOnboard = isOnboard && !!invitation.target_student_id;
  const isTeacherOnboard = isOnboard && !!invitation.target_teacher_id;
  const needsPassword = isReset || (isStudentOnboard && !invitation.target_student_has_password) || (!isOnboard);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', padding: 16, boxSizing: 'border-box' }}>
      <div style={{ width: 'min(420px, 100%)', padding: 24, border: '1px solid #ccc', borderRadius: 8, background: '#fff' }}>
        <h2 style={{ marginTop: 0 }}>{isReset ? '비밀번호 변경' : isOnboard ? '약관 동의하고 시작하기' : '학생 초대 가입'}</h2>
        <p><strong>학교:</strong> {invitation.school_name}</p>
        {!isReset && invitation.inviter_name && <p><strong>초대자:</strong> {invitation.inviter_name}</p>}
        {isReset && invitation.target_student_name && <p><strong>대상 학생:</strong> {invitation.target_student_name} ({invitation.target_student_grad_year})</p>}
        {isStudentOnboard && invitation.target_student_name && <p><strong>학생:</strong> {invitation.target_student_name} ({invitation.target_student_grad_year})</p>}
        {isTeacherOnboard && invitation.target_teacher_name && <p><strong>선생님:</strong> {invitation.target_teacher_name}{invitation.target_teacher_subject ? ` (${invitation.target_teacher_subject})` : ''}</p>}
        {errorMsg && <p className="error-text">{errorMsg}</p>}

        <form onSubmit={submit} style={{ display: 'grid', gap: 10 }}>
          {!isReset && !isOnboard && (
            <>
              <input className="input" placeholder="졸업년도 4자리" value={gradYear} maxLength={4} onChange={(e) => setGradYear(e.target.value.replace(/[^0-9]/g, ''))} required />
              <input className="input" placeholder="이름" value={name} onChange={(e) => setName(e.target.value)} required />
            </>
          )}

          {(needsPassword) && (
            <>
              <input className="input" type="password" autoComplete="new-password" placeholder={isOnboard ? '비밀번호 설정 (8자 이상, 문자·숫자·특수문자 포함)' : '새 비밀번호 (8자 이상, 문자·숫자·특수문자 포함)'} value={password} onChange={(e) => setPassword(e.target.value)} required />
              <input className="input" type="password" autoComplete="new-password" placeholder="비밀번호 확인" value={password2} onChange={(e) => setPassword2(e.target.value)} required />
              <p className="muted small">앞뒤 공백은 제거되고 중간 공백은 유지됩니다. 128자 초과 불가.</p>
            </>
          )}

          {terms && (
            <details open={isOnboard}>
              <summary>이용약관 보기</summary>
              <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{terms}</pre>
            </details>
          )}

          {isOnboard && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              이용약관에 동의합니다.
            </label>
          )}

          <button className="btn primary" type="submit" disabled={saving}>
            {saving ? '처리 중...' : (isReset ? '비밀번호 변경' : isOnboard ? '동의하고 시작' : '동의하고 가입')}
          </button>
        </form>
      </div>
    </div>
  );
}
