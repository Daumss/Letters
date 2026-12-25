import React, { useState, useEffect, useRef } from 'react';
import AutocompleteInput from '../src/components/AutocompleteInput';
import { buildSubjectOptions } from '../src/declare/subjectOptions';
import { apiFetch, setCsrfToken } from '../src/api';

export default function LoginPage() {
  const [role, setRole] = useState('STUDENT');
  const [schoolName, setSchoolName] = useState('');
  const [selectedSchoolId, setSelectedSchoolId] = useState(null);
  const [gradYear, setGradYear] = useState('');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [password, setPassword] = useState('');
  const [passwordSetup, setPasswordSetup] = useState('');
  const [passwordSetup2, setPasswordSetup2] = useState('');

  const [schoolOptions, setSchoolOptions] = useState([]);
  const [dbGradYears, setDbGradYears] = useState([]);
  const [dbSubjects, setDbSubjects] = useState([]);
  const [showTerms, setShowTerms] = useState(false);
  const [termsContent, setTermsContent] = useState('');
  const [pending, setPending] = useState(null); // { kind: 'consent'|'first_password', ticket }
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [viewport, setViewport] = useState(() => ({
    height: typeof window !== 'undefined' ? window.visualViewport?.height || window.innerHeight : 800,
    offsetTop: typeof window !== 'undefined' ? window.visualViewport?.offsetTop || 0 : 0
  }));
  const loginShellRef = useRef(null);
  const schoolInputRef = useRef(null);
  const gradYearInputRef = useRef(null);
  const nameInputRef = useRef(null);
  const subjectInputRef = useRef(null);
  const formRowRef = useRef(null);
  const [loginShellWidth, setLoginShellWidth] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch('/api/auth/check');
        if (data.hasCookie && data.user) {
          setCsrfToken(data.csrf || '');
          window.location.href = '/home';
        }
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const syncViewport = () => setViewport({ height: vv.height, offsetTop: vv.offsetTop });
    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !formRowRef.current) return;
    const target = formRowRef.current;
    const gap = 14;
    const getElementMetrics = (element) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      const style = window.getComputedStyle(element);
      return { width: rect.width, marginLeft: parseFloat(style.marginLeft) || 0, marginRight: parseFloat(style.marginRight) || 0 };
    };
    const updateWidth = () => {
      const school = getElementMetrics(schoolInputRef.current?.parentElement);
      const gradYear = getElementMetrics(gradYearInputRef.current?.parentElement);
      const studentName = getElementMetrics(nameInputRef.current?.parentElement);
      const subject = getElementMetrics(subjectInputRef.current?.parentElement);
      if (!school || !studentName) return;
      const second = role === 'STUDENT' ? gradYear : subject;
      if (!second) return;
      setLoginShellWidth(Math.ceil(school.width + school.marginLeft + school.marginRight + second.width + second.marginLeft + second.marginRight + gap + studentName.width + studentName.marginLeft + studentName.marginRight));
    };
    updateWidth();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth);
      return () => window.removeEventListener('resize', updateWidth);
    }
    const observer = new ResizeObserver(updateWidth);
    observer.observe(target);
    [schoolInputRef, gradYearInputRef, nameInputRef, subjectInputRef].forEach((ref) => { if (ref.current?.parentElement) observer.observe(ref.current.parentElement); });
    window.addEventListener('resize', updateWidth);
    return () => { observer.disconnect(); window.removeEventListener('resize', updateWidth); };
  }, [role]);

  useEffect(() => {
    let active = true;
    const fetchSchools = async () => {
      const query = schoolName.trim();
      if (!query) { setSchoolOptions([]); return; }
      try {
        const data = await apiFetch(`/api/auth/schools/search?query=${encodeURIComponent(query)}`);
        if (active) setSchoolOptions(Array.isArray(data) ? data : []);
      } catch { if (active) setSchoolOptions([]); }
    };
    const timer = setTimeout(fetchSchools, 150);
    return () => { active = false; clearTimeout(timer); };
  }, [schoolName]);

  useEffect(() => {
    let active = true;
    const fetchMeta = async () => {
      const query = schoolName.trim();
      if (!query && !selectedSchoolId) { setDbGradYears([]); setDbSubjects([]); return; }
      const params = new URLSearchParams();
      if (selectedSchoolId) params.set('schoolId', String(selectedSchoolId));
      if (query) params.set('schoolName', query);
      try {
        const [gradRes, subjectRes] = await Promise.all([
          apiFetch(`/api/auth/grad-years?${params.toString()}`),
          apiFetch(`/api/auth/subjects?${params.toString()}`)
        ]);
        if (!active) return;
        setDbGradYears(Array.isArray(gradRes) ? gradRes : []);
        setDbSubjects(Array.isArray(subjectRes) ? subjectRes : []);
      } catch {
        if (!active) return;
        setDbGradYears([]); setDbSubjects([]);
      }
    };
    const timer = setTimeout(fetchMeta, 150);
    return () => { active = false; clearTimeout(timer); };
  }, [schoolName, selectedSchoolId]);

  useEffect(() => {
    if (role !== 'STUDENT') return;
    const digits = String(gradYear || '').replace(/\D/g, '').slice(0, 4);
    if (digits !== gradYear) setGradYear(digits);
  }, [gradYear, role]);

  const subjectOptions = buildSubjectOptions(dbSubjects);
  const minViewport = 320;
  const maxViewport = 860;
  const viewportRatio = Math.min(Math.max((viewport.height - minViewport) / (maxViewport - minViewport), 0), 1);
  const compact = 1 - viewportRatio;
  const contentMaxWidth = viewport.height < 560 ? 860 : viewport.height < 760 ? 930 : 980;
  const titleSize = 56 - compact * 18;
  const shellPaddingY = 28 - compact * 10;
  const shellPaddingX = 28 - compact * 10;
  const titleMarginBottom = 34 - compact * 14;
  const controlHeight = 54 - Math.round(compact * 8);
  const controlFontSize = 16 - Math.round(compact * 2);
  const contentOffset = viewport.offsetTop + (viewport.height - minViewport) * 0.18;

  const inputStyle = { height: `${controlHeight}px`, padding: '0 14px', fontSize: `${controlFontSize}px`, border: '1px solid #cbd5e1', borderRadius: '10px', boxSizing: 'border-box', outline: 'none', width: '100%', minWidth: 0, backgroundColor: '#fff' };
  const schoolInputStyle = { ...inputStyle, width: '240px', flex: '0 0 240px' };
  const middleInputStyle = { ...inputStyle, width: '112px', flex: '0 0 112px' };
  const nameInputStyle = { ...inputStyle, width: '132px', flex: '0 0 132px' };
  const buttonStyle = { ...inputStyle, width: '100%', border: 'none', backgroundColor: '#0070f3', color: 'white', cursor: 'pointer', fontWeight: 700 };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const body = role === 'STUDENT'
        ? { role, schoolName, gradYear: Number(gradYear), name, password }
        : { role, schoolName, name, subject };
      const data = await apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify(body) });
      if (data.status === 'SUCCESS') {
        setCsrfToken(data.csrf || '');
        window.location.href = '/home';
        return;
      }
      if (data.status === 'REQUIRE_PASSWORD_SETUP') {
        setPending({ kind: 'first_password', ticket: data.ticket });
        setTermsContent('');
        setShowTerms(false);
        return;
      }
      if (data.status === 'REQUIRE_CONSENT') {
        setPending({ kind: 'consent', ticket: data.ticket, role });
        setTermsContent(data.terms || '');
        setShowTerms(true);
        return;
      }
      setError('알 수 없는 응답입니다.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitConsentOrSetup = async () => {
    if (!pending) return;
    setError('');
    setLoading(true);
    try {
      if (pending.kind === 'first_password') {
        if (passwordSetup !== passwordSetup2) throw new Error('비밀번호가 일치하지 않습니다.');
        const data = await apiFetch('/api/auth/password/setup', { method: 'POST', body: JSON.stringify({ ticket: pending.ticket, password: passwordSetup }) });
        setCsrfToken(data.csrf || '');
        window.location.href = '/home';
        return;
      }
      const payload = { ticket: pending.ticket };
      if (pending.role === 'STUDENT') {
        if (passwordSetup !== passwordSetup2) throw new Error('비밀번호가 일치하지 않습니다.');
        payload.password = passwordSetup;
      }
      const data = await apiFetch('/api/auth/consent', { method: 'POST', body: JSON.stringify(payload) });
      setCsrfToken(data.csrf || '');
      window.location.href = '/home';
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const closeModal = () => { if (!loading) { setShowTerms(false); setPending(null); setPasswordSetup(''); setPasswordSetup2(''); } };

  return (
    <div style={{ minHeight: '100dvh', background: 'linear-gradient(180deg, #f8fafc 0%, #eef4ff 100%)', padding: '24px', boxSizing: 'border-box' }}>
      <div style={{ minHeight: `${Math.max(viewport.height - 48, 280)}px`, display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: `${contentOffset}px`, boxSizing: 'border-box' }}>
        <div ref={loginShellRef} style={{ width: loginShellWidth ? `${loginShellWidth}px` : 'min(100%, 980px)', maxWidth: '100%', margin: '0 auto', textAlign: 'center' }}>
          <h1 style={{ margin: `0 0 ${titleMarginBottom}px`, fontSize: `clamp(38px, ${titleSize}px, 56px)`, lineHeight: 1.05, letterSpacing: '-0.04em', color: '#0f172a' }}>Letters</h1>
          <div style={{ width: '100%', padding: `${shellPaddingY}px ${shellPaddingX}px`, border: '1px solid #dbe4f0', borderRadius: '24px', backgroundColor: 'rgba(255, 255, 255, 0.96)', boxShadow: '0 20px 48px rgba(15, 23, 42, 0.08)', boxSizing: 'border-box' }}>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginBottom: `${20 - compact * 6}px`, flexWrap: 'wrap' }}>
              {['STUDENT', 'TEACHER'].map((r) => (
                <button key={r} type="button" onClick={() => { setRole(r); setError(''); }} style={{ minWidth: '96px', height: `${Math.max(controlHeight - 6, 40)}px`, padding: '0 18px', borderRadius: '999px', border: '1px solid #cbd5e1', backgroundColor: role === r ? '#111827' : '#fff', color: role === r ? '#fff', cursor: 'pointer', fontSize: `${Math.max(controlFontSize - 1, 13)}px`, fontWeight: 700 }}>
                  {r === 'STUDENT' ? '학생' : '선생님'}
                </button>
              ))}
            </div>

            <form onSubmit={submit} style={{ display: 'grid', gap: '14px' }}>
              <div ref={formRowRef} style={{ display: 'flex', justifyContent: 'center', alignItems: 'stretch', gap: '14px', flexWrap: 'nowrap', width: '100%', minWidth: 0, overflowX: 'auto', paddingBottom: '2px' }}>
                <AutocompleteInput inputRef={schoolInputRef} value={schoolName} onChange={(v) => { setSchoolName(v); setSelectedSchoolId(null); }} onSelectOption={(opt) => { setSchoolName(opt?.label ?? ''); setSelectedSchoolId(opt?.value ?? null); }} options={schoolOptions} placeholder="학교명" required style={schoolInputStyle} />
                {role === 'STUDENT' ? (
                  <AutocompleteInput inputRef={gradYearInputRef} value={gradYear} onChange={setGradYear} options={dbGradYears} placeholder="졸업년도" inputMode="numeric" maxLength={4} required style={middleInputStyle} filterMode="prefix" />
                ) : (
                  <AutocompleteInput inputRef={subjectInputRef} value={subject} onChange={setSubject} options={subjectOptions} placeholder="담당 과목" required style={middleInputStyle} filterMode="includes" />
                )}
                <AutocompleteInput inputRef={nameInputRef} value={name} onChange={setName} options={[]} placeholder="이름" required style={nameInputStyle} filterMode="none" />
              </div>

              {role === 'STUDENT' && (
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="비밀번호 (첫 로그인/신규가입이면 비워두고 진행 가능)" autoComplete="current-password" style={inputStyle} />
              )}

              {error && <p className="error-text" style={{ margin: 0 }}>{error}</p>}
              <button type="submit" style={buttonStyle} disabled={loading}>{loading ? '처리 중...' : '로그인 / 가입 진행'}</button>
              {role === 'STUDENT' && <p className="muted" style={{ margin: 0, fontSize: 13 }}>첫 로그인 또는 신규 가입이면 비밀번호를 새로 설정합니다. 같은 학교·졸업년도·이름의 계정이 여러 개면 관리자 비밀번호 변경 링크가 필요합니다.</p>}
            </form>
          </div>
        </div>
      </div>

      {pending && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16, zIndex: 50 }}>
          <div style={{ width: 'min(720px, 100%)', maxHeight: '85vh', overflow: 'auto', background: '#fff', borderRadius: 16, padding: 20, boxSizing: 'border-box' }}>
            <h2 style={{ marginTop: 0 }}>{pending.kind === 'consent' ? '약관 동의 및 비밀번호 설정' : '첫 비밀번호 설정'}</h2>
            {termsContent && <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13, lineHeight: 1.6, background: '#f8fafc', padding: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}>{termsContent}</pre>}
            <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
              <input type="password" value={passwordSetup} onChange={(e) => setPasswordSetup(e.target.value)} placeholder="새 비밀번호 (8자 이상, 문자·숫자·특수문자 포함)" autoComplete="new-password" style={inputStyle} />
              <input type="password" value={passwordSetup2} onChange={(e) => setPasswordSetup2(e.target.value)} placeholder="새 비밀번호 확인" autoComplete="new-password" style={inputStyle} />
              <p className="muted" style={{ margin: 0, fontSize: 13 }}>앞뒤 공백은 제거되고 중간 공백은 유지됩니다. 128자 초과는 불가합니다.</p>
              {error && <p className="error-text" style={{ margin: 0 }}>{error}</p>}
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn" onClick={closeModal} disabled={loading}>취소</button>
                <button type="button" className="btn primary" onClick={submitConsentOrSetup} disabled={loading}>{loading ? '처리 중...' : '동의하고 계속'}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
