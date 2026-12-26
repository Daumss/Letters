import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import MDEditor from '@uiw/react-md-editor';
import Common from '../src/components/common';
import SafeLetterBody from '../src/components/SafeLetterBody';
import { useUser } from '../src/useUser';
import { apiFetch } from '../src/api';

function toMediaName(value) {
  if (typeof value !== 'string' || !value) return null;
  const clean = value.split('?')[0];
  const parts = clean.split('/');
  const name = parts[parts.length - 1];
  return /^[A-Za-z0-9._-]+$/.test(name) ? name : null;
}

export default function ComposePage() {
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const editId = search.get('id');
  const replyTo = search.get('replyTo');
  const { user, loading } = useUser();

  const [title, setTitle] = useState('');
  const [contents, setContents] = useState('');
  const [people, setPeople] = useState(null);
  const [selected, setSelected] = useState([]);
  const [isSchoolLetter, setIsSchoolLetter] = useState(false);
  const [replyTarget, setReplyTarget] = useState(null);
  const [existingMedia, setExistingMedia] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftStatus, setDraftStatus] = useState('');
  const [loadingData, setLoadingData] = useState(true);
  const [darkMode, setDarkMode] = useState(() => typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : false);

  useEffect(() => { if (!loading && !user) navigate('/login', { replace: true }); }, [loading, user, navigate]);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setDarkMode(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setLoadingData(true); setError('');
      if (!editId && !replyTo) {
        try {
          const data = await apiFetch('/api/letters/draft');
          if (!cancelled && data.draft) {
            setTitle(data.draft.title || '');
            setContents(data.draft.contents || '');
            setExistingMedia(Array.isArray(data.draft.media) ? data.draft.media : []);
            setSelected(Array.isArray(data.draft.recipients) ? data.draft.recipients : []);
            setIsSchoolLetter(Boolean(data.draft.is_school_letter) && Boolean(user.isAdmin));
          }
        } catch (err) { if (!cancelled) setError(err.message); }
      }
      try {
        if (editId) {
          const data = await apiFetch(`/api/letters/${editId}`);
          if (cancelled) return;
          setTitle(data.title || '');
          setContents(data.contents || '');
          setIsSchoolLetter(Boolean(data.is_school_letter));
          setExistingMedia(Array.isArray(data.media) ? data.media : []);
        }
        if (replyTo) {
          const data = await apiFetch(`/api/letters/${replyTo}`);
          if (cancelled) return;
          setReplyTarget(data);
          setSelected([{ id: data.sender_id, isStudent: data.is_student, name: data.sender_name }]);
          if (!title) setTitle(data.title ? `Re: ${data.title}` : '');
        } else if (user.role === 'STUDENT' && !editId) {
          const data = await apiFetch('/api/people');
          if (cancelled) return;
          setPeople(data);
        } else {
          setPeople(null);
        }
      } catch (err) { if (!cancelled) setError(err.message); }
      finally { if (!cancelled) setLoadingData(false); }
    })();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, editId, replyTo]);

  const toggleRecipient = (recipient) => {
    setSelected((prev) => {
      const exists = prev.some((r) => r.id === recipient.id && r.isStudent === recipient.isStudent);
      if (exists) return prev.filter((r) => !(r.id === recipient.id && r.isStudent === recipient.isStudent));
      return [...prev, recipient];
    });
  };

  const selectedKey = (r) => `${r.isStudent ? 's' : 't'}-${r.id}`;
  const selectedSet = useMemo(() => new Set(selected.map(selectedKey)), [selected]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!contents.trim()) return setError('편지 내용을 입력해 주세요.');
    if (!editId && !replyTo && !isSchoolLetter && selected.length === 0) return setError('받을 사람을 선택해 주세요.');
    if (user.role === 'STUDENT' && selected.some((r) => r.isStudent)) return setError('학생은 다른 학생에게 편지를 보낼 수 없습니다.');
    setSaving(true);
    try {
      const payload = { title: title.trim() || null, contents, media: existingMedia.map(toMediaName).filter(Boolean) };
      let url = '/api/letters';
      let method = 'POST';
      if (editId) { url = `/api/letters/${editId}`; method = 'PUT'; }
      else {
        payload.recipients = selected.map((r) => ({ id: r.id, isStudent: r.isStudent, name: r.name }));
        payload.isSchoolLetter = Boolean(isSchoolLetter && user.isAdmin);
        if (replyTo) payload.replyTo = Number(replyTo);
      }
      const data = await apiFetch(url, { method, body: JSON.stringify(payload) });
      navigate(`/letters/${data.id || editId}`);
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const saveDraft = async () => {
    setError('');
    setSavingDraft(true);
    try {
      const payload = {
        title: title.trim() || null,
        contents,
        media: existingMedia.map(toMediaName).filter(Boolean),
        recipients: selected.map((r) => ({ id: r.id, isStudent: r.isStudent, name: r.name })),
        isSchoolLetter: Boolean(isSchoolLetter && user.isAdmin)
      };
      await apiFetch('/api/letters/draft', { method: 'PUT', body: JSON.stringify(payload) });
      setDraftStatus('saved');
    } catch (err) { setError(err.message); }
    finally { setSavingDraft(false); }
  };

  if (loading || !user) return null;
  const canCompose = user.role === 'STUDENT' || Boolean(replyTo);
  const showRecipientPicker = !editId && !replyTo && user.role === 'STUDENT';

  return (
    <Common user={user}>
      <div className="page">
        <div>
          <h1 className="page-title">{editId ? '편지 수정' : replyTo ? '답장 쓰기' : '편지 쓰기'}</h1>
          <p className="muted" style={{ marginTop: 6 }}>{editId ? '보낸 편지를 다듬습니다.' : replyTo ? '답장을 씁니다.' : '마음을 편지로 남깁니다.'}</p>
        </div>
        {error && <p className="error-text">{error}</p>}
        {draftStatus === 'saved' && <p className="muted small">초안이 저장되었습니다.</p>}
        {!canCompose && !editId && <p className="muted">선생님은 받은 편지에서 답장만 보낼 수 있습니다.</p>}

        {replyTarget && (
          <div className="card section">
            <div className="muted">답장 대상</div>
            <div className="list-item-title">{replyTarget.sender_name}</div>
            <div className="list-item-meta">{replyTarget.title || '(제목 없음)'}</div>
          </div>
        )}

        {editId && <p className="muted">수정 시 수신자/첨부는 변경할 수 없습니다(첨부는 기존 유지).</p>}

        <form onSubmit={submit} className="form">
          {showRecipientPicker && (
            <section className="section">
              <h2>받는 사람</h2>
              {loadingData && <p className="muted">불러오는 중...</p>}
              {people && (
                <div className="recipient-group">
                  <div className="recipient-group-title">선생님</div>
                  {people.teachers.length === 0 && <p className="muted">선생님이 없습니다.</p>}
                  {people.teachers.map((t) => {
                    const r = { id: t.id, isStudent: false, name: t.name };
                    const key = selectedKey(r);
                    return (
                      <label key={key} className="check-row">
                        <input type="checkbox" checked={selectedSet.has(key)} onChange={() => toggleRecipient(r)} />
                        <span>{t.name}</span><span className="muted"> · {t.subject || '과목 없음'}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              {user.isAdmin && !replyTo && (
                <label className="check-row">
                  <input type="checkbox" checked={isSchoolLetter} onChange={(e) => setIsSchoolLetter(e.target.checked)} />
                  <span>학교 전체 편지로 보내기 (관리자)</span>
                </label>
              )}
            </section>
          )}

          <label className="field">
            <span className="field-label">제목</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="제목 (선택)" maxLength={200} />
          </label>

          <div className="field">
            <span className="field-label">내용</span>
            <p className="muted small">%name% 을 쓰면 받는 사람 이름으로 바뀝니다.</p>
            <div data-color-mode={darkMode ? 'dark' : 'light'}>
              <MDEditor value={contents} onChange={(v) => setContents(v || '')} height={360} preview="edit" textareaProps={{ placeholder: '편지 내용을 적어 주세요.' }} />
              <SafeLetterBody content={contents} />
            </div>
            <p className="muted small">이미지 업로드는 아직 준비 중입니다. (수식: $...$, $$...$$)</p>
          </div>

          {existingMedia.length > 0 && (
            <div className="section"><div className="field-label">기존 첨부</div><ul className="muted">{existingMedia.map((m) => <li key={m}>{m}</li>)}</ul></div>
          )}

          <div className="action-row">
            <button type="button" className="btn" onClick={saveDraft} disabled={savingDraft || loadingData}>{savingDraft ? '초안 저장 중...' : '임시 저장'}</button>
            <button type="submit" className="btn primary" disabled={saving || loadingData || (!canCompose && !editId)}>{saving ? '저장 중...' : editId ? '수정 저장' : '보내기'}</button>
            <button type="button" className="btn" onClick={() => navigate(editId ? `/letters/${editId}` : (replyTo ? `/letters/${replyTo}` : '/letters'))}>취소</button>
          </div>
        </form>
      </div>
    </Common>
  );
}
