import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import MarkdownPreview from '@uiw/react-markdown-preview';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import '@uiw/react-markdown-preview/markdown.css';
import Common from '../src/components/common';
import { useUser } from '../src/useUser';

const formatDate = (value) => (value ? new Date(value).toLocaleString('ko-KR') : '');

function LetterDetail({ user }) {
  const navigate = useNavigate();
  const { id } = useParams();
  const [letter, setLetter] = useState(null);
  const [edits, setEdits] = useState(null);
  const [showEdits, setShowEdits] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setLetter(null);
    setEdits(null);
    setShowEdits(false);
    setError('');
    fetch(`/api/letters/${id}`, { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '편지를 불러오지 못했습니다.');
        setLetter(data);
      })
      .catch((err) => setError(err.message));
  }, [id]);

  const isOwner = letter && letter.is_student === (user.role === 'STUDENT') && letter.sender_id === user.id;

  const loadEdits = async () => {
    setError('');
    try {
      const res = await fetch(`/api/letters/${id}/edits`, { credentials: 'include' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '수정 기록을 불러오지 못했습니다.');
      setEdits(data);
      setShowEdits(true);
    } catch (err) {
      setError(err.message);
    }
  };

  const deleteEdits = async () => {
    if (!window.confirm('수정 기록을 모두 삭제하시겠습니까? 삭제 후에는 선생님도 기록을 볼 수 없습니다.')) return;
    setError('');
    try {
      const res = await fetch(`/api/letters/${id}/edits`, {
        method: 'DELETE',
        credentials: 'include'
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '수정 기록 삭제 실패');
      setEdits([]);
      setShowEdits(true);
      setLetter((prev) => ({ ...prev, deleted_edit_history: true }));
    } catch (err) {
      setError(err.message);
    }
  };

  if (error && !letter) {
    return (
      <Common user={user}>
        <div className="page">
          <p className="error-text">{error}</p>
          <button className="btn" onClick={() => navigate('/letters')}>목록으로</button>
        </div>
      </Common>
    );
  }

  if (!letter) {
    return (
      <Common user={user}>
        <div className="page"><p className="muted">불러오는 중...</p></div>
      </Common>
    );
  }

  return (
    <Common user={user}>
      <div className="page">
        <button className="btn small" onClick={() => navigate('/letters')}>← 편지 목록</button>
        {error && <p className="error-text">{error}</p>}

        <article className="letter-detail card">
          <div className="letter-header">
            {letter.is_school_letter && <span className="badge">학교 전체 편지</span>}
            {letter.reply_to && <span className="badge">답장</span>}
            <h1 className="letter-title">{letter.title || '(제목 없음)'}</h1>
            <div className="list-item-meta">
              보낸이: {letter.sender_name}
              {letter.sender_graduation_year ? ` (${letter.sender_graduation_year}년 졸업)` : ''}
              {!letter.is_student ? ' 선생님' : ''} · {formatDate(letter.created_at)}
            </div>
          </div>

          <div className="letter-body">
            <MarkdownPreview
              source={letter.contents}
              rehypePlugins={[rehypeKatex]}
              skipHtml
            />
          </div>

          {letter.media && letter.media.length > 0 && (
            <div className="letter-media">
              {letter.media.map((url) => (
                <img key={url} src={url} alt="첨부 이미지" />
              ))}
            </div>
          )}
        </article>

        <div className="action-row">
          {user.role === 'TEACHER' && letter.is_student && (
            <button className="btn primary" onClick={() => navigate(`/compose?replyTo=${letter.id}`)}>
              답장 작성
            </button>
          )}
          {isOwner && (
            <button className="btn" onClick={() => navigate(`/compose?id=${letter.id}`)}>
              수정
            </button>
          )}
          {user.role === 'TEACHER' && !showEdits && (
            <button className="btn" onClick={loadEdits}>수정 기록 보기</button>
          )}
          {isOwner && user.role === 'STUDENT' && !letter.deleted_edit_history && (
            <button className="btn danger" onClick={deleteEdits}>수정 기록 삭제</button>
          )}
        </div>

        {showEdits && (
          <section className="section">
            <h2>수정 기록</h2>
            {letter.deleted_edit_history && <p className="muted">수정 기록이 삭제되었습니다.</p>}
            {edits && edits.length === 0 && !letter.deleted_edit_history && (
              <p className="muted">수정 기록이 없습니다.</p>
            )}
            {edits && edits.map((edit, index) => (
              <div key={edit.id} className="card edit-item">
                <div className="list-item-meta">
                  수정 {index + 1} · {formatDate(edit.edited_at)} · 제목: {edit.title || '(제목 없음)'}
                </div>
                <div className="letter-body">
                  <MarkdownPreview source={edit.contents} rehypePlugins={[rehypeKatex]} skipHtml />
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    </Common>
  );
}

function LetterRow({ letter, onClick }) {
  return (
    <div className="list-item clickable" onClick={onClick}>
      <div>
        <div className="list-item-title">
          {letter.is_school_letter && <span className="badge">전체</span>}
          {letter.reply_to && <span className="badge">답장</span>}
          {letter.title || '(제목 없음)'}
        </div>
        <div className="list-item-meta">
          {letter.sender_name}
          {!letter.is_student ? ' 선생님' : ''} · {formatDate(letter.created_at)}
        </div>
      </div>
    </div>
  );
}

function LetterList({ user }) {
  const navigate = useNavigate();
  const [letters, setLetters] = useState([]);
  const [error, setError] = useState('');
  const [view, setView] = useState('compact');
  const open = (letter) => navigate(`/letters/${letter.id}`);

  useEffect(() => {
    fetch('/api/letters', { credentials: 'include' })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '편지 목록을 불러오지 못했습니다.');
        setLetters(data);
      })
      .catch((err) => setError(err.message));
  }, []);

  let sections = [];
  if (view === 'compact') {
    const byId = new Map(letters.map((l) => [l.id, l]));
    const roots = [];
    const repliesByRoot = new Map();
    for (const letter of letters) {
      let root = letter;
      const seen = new Set();
      while (root.reply_to && byId.has(root.reply_to) && !seen.has(root.reply_to)) {
        seen.add(root.reply_to);
        root = byId.get(root.reply_to);
      }
      if (root.id === letter.id) {
        roots.push(letter);
      } else {
        if (!repliesByRoot.has(root.id)) repliesByRoot.set(root.id, []);
        repliesByRoot.get(root.id).push(letter);
      }
    }
    sections = [{ title: '', items: roots, repliesByRoot }];
  } else {
    const isMine = (l) => l.is_student === (user.role === 'STUDENT') && l.sender_id === user.id;
    sections = [
      { title: '답장', items: letters.filter((l) => l.reply_to) },
      { title: '보낸 편지', items: letters.filter((l) => !l.reply_to && isMine(l)) },
      { title: '받은 편지', items: letters.filter((l) => !l.reply_to && !isMine(l)) }
    ].filter((s) => s.items.length > 0);
  }

  return (
    <Common user={user}>
      <div className="page">
        <div className="page-head">
          <h1 className="page-title">편지</h1>
          <div className="view-toggle" role="group" aria-label="편지 목록 보기">
            <button type="button" className={view === 'compact' ? 'active' : ''} onClick={() => setView('compact')}>캠팩트</button>
            <button type="button" className={view === 'split' ? 'active' : ''} onClick={() => setView('split')}>나누어 보기</button>
          </div>
        </div>
        {error && <p className="error-text">{error}</p>}
        <div className="action-row">
          {user.role === 'STUDENT' && (
            <button className="btn primary" onClick={() => navigate('/compose')}>편지 작성</button>
          )}
        </div>
        {letters.length === 0 && !error && <p className="muted">편지가 없습니다.</p>}
        {sections.map((section) => (
          <section key={section.title || 'compact'} className="section">
            {section.title && <h2>{section.title}</h2>}
            <ul className="list">
              {section.items.map((letter) => (
                <li key={letter.id}>
                  <LetterRow letter={letter} onClick={() => open(letter)} />
                  {section.repliesByRoot?.get(letter.id)?.length > 0 && (
                    <ul className="list thread-replies">
                      {section.repliesByRoot.get(letter.id).map((reply) => (
                        <li key={reply.id}>
                          <LetterRow letter={reply} onClick={() => open(reply)} />
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Common>
  );
}

export default function LettersPage() {
  const { id } = useParams();
  const { user, loading } = useUser();
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading && !user) navigate('/login', { replace: true });
  }, [loading, user, navigate]);

  if (loading || !user) return null;
  return id ? <LetterDetail user={user} /> : <LetterList user={user} />;
}
