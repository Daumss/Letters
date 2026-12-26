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
  const [pending, setPending] = useState(null); // { kind: 'consent'|'first_password', ticket, role }
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [viewport, setViewport] = useState(() => ({
    height:
      typeof window !== 'undefined'
        ? window.visualViewport?.height || window.innerHeight
        : 800,
    offsetTop:
      typeof window !== 'undefined' ? window.visualViewport?.offsetTop || 0 : 0,
    keyboardOpen: false,
  }));

  const gradYearRef = useRef(null);
  const studentNameRef = useRef(null);
  const teacherNameRef = useRef(null);
  const submitBtnRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const cardRef = useRef(null);
  const canvasRef = useRef(null);

  // 키보드/뷰포트 변화 추적
  // 파티클 네트워크 캔버스 (발사형 신규 점 + 감속 페이드인 + 화면 밖 페이드아웃)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let animationFrameId;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let particles = [];
    let targetCount = 64;
    let lastShotAt = 0;

    const mouse = { x: null, y: null, radius: 130 };

    const createBaseParticle = (x, y, alpha = 0.85) => ({
      x: x ?? Math.random() * width,
      y: y ?? Math.random() * height,
      vx: (Math.random() - 0.5) * 0.85,
      vy: (Math.random() - 0.5) * 0.85,
      radius: Math.random() * 1.8 + 4,
      alpha,
      targetAlpha: 0.85,
      state: 'normal', // 'launching' | 'normal' | 'fadingOut'
      drag: 1,
    });

    const launchShotParticle = () => {
      if (particles.length < 2) return;

      const from = particles[Math.floor(Math.random() * particles.length)];
      let to = particles[Math.floor(Math.random() * particles.length)];
      if (to === from) {
        to = {
          x: Math.random() * width,
          y: Math.random() * height,
        };
      }

      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const dist = Math.hypot(dx, dy) || 1;
      const initialSpeed = Math.min(Math.max(dist * 0.032, 3.2), 7.5);

      particles.push({
        x: from.x,
        y: from.y,
        vx: (dx / dist) * initialSpeed,
        vy: (dy / dist) * initialSpeed,
        radius: Math.random() * 1.8 + 3.5,
        alpha: 0,
        targetAlpha: 0.88,
        state: 'launching',
        drag: 0.955,
      });
    };

    const initParticles = () => {
      targetCount = Math.min(Math.max(Math.floor((width * height) / 14000), 30), 120);
      particles = Array.from({ length: targetCount }, () =>
        createBaseParticle(undefined, undefined, 0.85)
      );
    };

    const syncSize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initParticles();
    };

    syncSize();

    const handleMouseMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
    };

    const handleTouchMove = (e) => {
      if (e.touches.length > 0) {
        mouse.x = e.touches[0].clientX;
        mouse.y = e.touches[0].clientY;
      }
    };

    const handlePointerLeave = () => {
      mouse.x = null;
      mouse.y = null;
    };

    window.addEventListener('resize', syncSize);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('mouseout', handlePointerLeave);
    window.addEventListener('touchend', handlePointerLeave);

    const draw = (now = 0) => {
      ctx.clearRect(0, 0, width, height);

      // 가끔씩 다른 점으로 새 점 발사 (개수 상한 유지)
      if (now - lastShotAt > 1000 && particles.length < targetCount + 12) {
        launchShotParticle();
        lastShotAt = now;
      }

      const margin = 24;

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];

        if (p.state === 'launching') {
          p.x += p.vx;
          p.y += p.vy;
          p.vx *= p.drag;
          p.vy *= p.drag;

          // 속도가 줄어들면서 서서히 밝아짐
          p.alpha = Math.min(p.targetAlpha, p.alpha + 0.032);

          const speed = Math.hypot(p.vx, p.vy);
          if (speed < 0.95) {
            p.state = 'normal';
            p.vx = (Math.random() - 0.5) * 0.85;
            p.vy = (Math.random() - 0.5) * 0.85;
          }
        } else {
          p.x += p.vx;
          p.y += p.vy;

          if (p.alpha < p.targetAlpha && p.state !== 'fadingOut') {
            p.alpha = Math.min(p.targetAlpha, p.alpha + 0.02);
          }
        }

        // 화면 밖으로 나가면 반사 대신 서서히 투명해지며 제거
        const isOutside =
          p.x < -margin || p.x > width + margin || p.y < -margin || p.y > height + margin;

        if (isOutside) {
          p.state = 'fadingOut';
          p.alpha -= 0.035;
          if (p.alpha <= 0) {
            particles.splice(i, 1);
            // 제거된 만큼 일반 점으로 보충해 전체 개수 유지
            if (particles.length < targetCount) {
              const edge = Math.floor(Math.random() * 4);
              const spawnX =
                edge === 0 ? Math.random() * width : edge === 1 ? width - 4 : edge === 2 ? Math.random() * width : 4;
              const spawnY =
                edge === 0 ? 4 : edge === 1 ? Math.random() * height : edge === 2 ? height - 4 : Math.random() * height;
              particles.push(createBaseParticle(spawnX, spawnY, 0.05));
            }
            continue;
          }
        }

        if (mouse.x !== null && mouse.y !== null && p.state !== 'launching') {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < mouse.radius && dist > 0) {
            const force = (mouse.radius - dist) / mouse.radius;
            p.x += (dx / dist) * force * 1.4;
            p.y += (dy / dist) * force * 1.4;
          }
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
        ctx.fill();
      }

      for (let i = 0; i < particles.length; i++) {
        const p1 = particles[i];
        if (p1.alpha <= 0.02) continue;

        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          if (p2.alpha <= 0.02) continue;
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const dist = Math.hypot(dx, dy);

          if (dist < 110) {
            const opacity = (1 - dist / 110) * Math.min(p1.alpha, p2.alpha) * 0.45;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = `rgba(255, 255, 255, ${opacity})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      }

      animationFrameId = requestAnimationFrame(draw);
    };

    animationFrameId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', syncSize);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('mouseout', handlePointerLeave);
      window.removeEventListener('touchend', handlePointerLeave);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;

    const vv = window.visualViewport;
    const syncViewport = () => {
      const height = vv.height || window.innerHeight;
      const offsetTop = vv.offsetTop || 0;
      const keyboardOpen = window.innerHeight - height > 120;
      setViewport({ height, offsetTop, keyboardOpen });
    };

    syncViewport();
    vv.addEventListener('resize', syncViewport);
    vv.addEventListener('scroll', syncViewport);
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);

    return () => {
      vv.removeEventListener('resize', syncViewport);
      vv.removeEventListener('scroll', syncViewport);
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  // 모바일 키보드가 올라올 때 현재 입력칸이 가려지지 않게 스크롤
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleFocusIn = (e) => {
      const target = e.target;
      if (!(target instanceof HTMLElement)) return;
      if (!container.contains(target)) return;

      const run = () => {
        const containerRect = container.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        const topLimit = containerRect.top + 16;
        const bottomLimit = containerRect.bottom - 16;

        if (targetRect.top < topLimit) {
          container.scrollTop += targetRect.top - topLimit;
        } else if (targetRect.bottom > bottomLimit) {
          container.scrollTop += targetRect.bottom - bottomLimit;
        }
      };

      requestAnimationFrame(() => {
        run();
        setTimeout(run, 120);
        setTimeout(run, 320);
      });
    };

    container.addEventListener('focusin', handleFocusIn);
    return () => container.removeEventListener('focusin', handleFocusIn);
  }, [viewport.height, viewport.keyboardOpen]);

  const redirectToHome = () => {
    const searchParams = window.location.search;
    window.location.href = `/home${searchParams}`;
  };

  useEffect(() => {
    (async () => {
      try {
        const data = await apiFetch('/api/auth/check');
        if (data.hasCookie && data.user) {
          setCsrfToken(data.csrf || '');
          redirectToHome();
        }
      } catch {}
    })();
  }, []);

  // 선택된 학교 기준으로 졸업년도 / 과목 자동완성 데이터 로드
  useEffect(() => {
    if (!selectedSchoolId) {
      setDbGradYears([]);
      setDbSubjects([]);
      return;
    }

    if (role === 'STUDENT') {
      fetch(`/api/auth/grad-years?schoolId=${encodeURIComponent(selectedSchoolId)}`)
        .then((res) => res.json())
        .then((data) => setDbGradYears(Array.isArray(data) ? data : []))
        .catch(() => setDbGradYears([]));
    } else {
      fetch(`/api/auth/subjects?schoolId=${encodeURIComponent(selectedSchoolId)}`)
        .then((res) => res.json())
        .then((data) => setDbSubjects(Array.isArray(data) ? data : []))
        .catch(() => setDbSubjects([]));
    }
  }, [role, selectedSchoolId]);

  const isOnlyConsonant = (text) => /^[ㄱ-ㅎ]+$/.test(text);

  const handleSchoolChange = (e) => {
    const value = e.target.value;
    setSchoolName(value);
    setSelectedSchoolId(null);

    if (value.trim() && !isOnlyConsonant(value.trim())) {
      fetch(`/api/auth/schools/search?query=${encodeURIComponent(value)}`)
        .then((res) => res.json())
        .then((data) => setSchoolOptions(Array.isArray(data) ? data : []))
        .catch(() => setSchoolOptions([]));
    } else {
      setSchoolOptions([]);
    }
  };

  const handleGradYearChange = (e) => {
    const value = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
    setGradYear(value);
    if (value.length === 4 && studentNameRef.current) {
      studentNameRef.current.focus();
    }
  };

  const requestPermissionsAndRedirect = async () => {
    if ('Notification' in window && Notification.permission !== 'granted') {
      alert('롤링페이퍼 답장 알림을 받기 위해 알림 권한이 필요합니다.');
      await Notification.requestPermission();
    }
    redirectToHome();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (role === 'STUDENT' && gradYear.length !== 4) {
      alert('졸업년도는 정확히 4자리 숫자로 입력해야 합니다. (예: 2020)');
      if (gradYearRef.current) gradYearRef.current.focus();
      return;
    }

    if (role === 'TEACHER' && !subject.trim()) {
      alert('담당 과목을 입력해 주세요.');
      return;
    }

    const payload =
      role === 'STUDENT'
        ? { role, schoolName, gradYear: Number(gradYear), name, password }
        : { role, schoolName, name, subject };

    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (data.status === 'SUCCESS') {
        setCsrfToken(data.csrf || '');
        await requestPermissionsAndRedirect();
      } else if (data.status === 'REQUIRE_PASSWORD_SETUP') {
        setPending({ kind: 'first_password', ticket: data.ticket, role });
        setTermsContent('');
        setShowTerms(true);
      } else if (data.status === 'REQUIRE_CONSENT') {
        setPending({ kind: 'consent', ticket: data.ticket, role });
        setTermsContent(data.terms || '');
        setShowTerms(true);
      } else {
        alert(data.error || '로그인 처리 실패');
      }
    } catch (err) {
      alert(err.message || '로그인 처리 실패');
    } finally {
      setLoading(false);
    }
  };

  const handleAgreeTerms = async () => {
    if (!pending?.ticket) {
      alert('요청 정보가 없습니다. 다시 로그인해 주세요.');
      setShowTerms(false);
      setPending(null);
      return;
    }
    setLoading(true);
    try {
      if (pending.kind === 'first_password') {
        if (passwordSetup !== passwordSetup2) throw new Error('비밀번호가 일치하지 않습니다.');
        const data = await apiFetch('/api/auth/password/setup', {
          method: 'POST',
          body: JSON.stringify({ ticket: pending.ticket, password: passwordSetup }),
        });
        setCsrfToken(data.csrf || '');
        setShowTerms(false);
        await requestPermissionsAndRedirect();
        return;
      }

      const body = { ticket: pending.ticket };
      if (pending.role === 'STUDENT') {
        if (passwordSetup !== passwordSetup2) throw new Error('비밀번호가 일치하지 않습니다.');
        body.password = passwordSetup;
      }
      const data = await apiFetch('/api/auth/consent', {
        method: 'POST',
        body: JSON.stringify(body),
      });
      setCsrfToken(data.csrf || '');
      setShowTerms(false);
      await requestPermissionsAndRedirect();
    } catch (err) {
      alert(err.message || '회원가입 처리 실패');
    } finally {
      setLoading(false);
    }
  };

  const closeTerms = () => {
    if (loading) return;
    setShowTerms(false);
    setPending(null);
    setPasswordSetup('');
    setPasswordSetup2('');
  };

  const compact = viewport.keyboardOpen || viewport.height < 560;
  const subjectOptions = buildSubjectOptions(dbSubjects);

  const inputStyle = {
    width: '100%',
    boxSizing: 'border-box',
    padding: compact ? '9px 12px' : '11px 14px',
    borderRadius: '10px',
    border: '1px solid rgba(255, 255, 255, 0.55)',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    color: '#0f172a',
    fontSize: '15px',
    outline: 'none',
    scrollMarginBottom: '20px',
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: `${viewport.offsetTop}px`,
        left: 0,
        right: 0,
        height: `${viewport.height}px`,
        background: 'linear-gradient(135deg, #7dd3fc 0%, #38bdf8 38%, #2563eb 100%)',
        overflow: 'hidden',
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          zIndex: 0,
          pointerEvents: 'none',
        }}
      />

      <div
        ref={scrollContainerRef}
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          height: '100%',
          overflowY: viewport.keyboardOpen ? 'auto' : 'hidden',
          WebkitOverflowScrolling: 'touch',
          display: 'flex',
          justifyContent: 'center',
          alignItems: viewport.keyboardOpen ? 'flex-start' : 'center',
          padding: compact ? '12px 16px 28px' : '16px',
          boxSizing: 'border-box',
        }}
      >
        <div
          ref={cardRef}
          style={{
            width: '100%',
            maxWidth: '400px',
            padding: compact ? '16px 18px' : '24px 22px',
            borderRadius: '18px',
            background: 'rgba(255, 255, 255, 0.22)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            border: '1px solid rgba(255, 255, 255, 0.42)',
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.18)',
            boxSizing: 'border-box',
            flexShrink: 0,
          }}
        >
          <h1
            style={{
              margin: compact ? '0 0 8px 0' : '0 0 16px 0',
              textAlign: 'center',
              color: '#000000',
              fontSize: compact ? '20px' : 'clamp(24px, 3.2vw, 28px)',
              fontWeight: '700',
              letterSpacing: '0.5px',
              textShadow: '0 0 14px #FFF9C4, 0 0 26px #FEF9E7',
            }}
          >
            Letters
          </h1>

          <div
            style={{
              display: 'flex',
              marginBottom: compact ? '10px' : '14px',
              background: 'rgba(255, 255, 255, 0.2)',
              borderRadius: '10px',
              padding: '4px',
              gap: '4px',
            }}
          >
            <button
              type="button"
              style={{
                flex: 1,
                padding: compact ? '7px' : '9px',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: role === 'STUDENT' ? '700' : '500',
                background: role === 'STUDENT' ? '#ffffff' : 'transparent',
                color: role === 'STUDENT' ? '#1d4ed8' : '#ffffff',
              }}
              onClick={() => { setRole('STUDENT'); setError(''); }}
            >
              졸업생/재학생
            </button>
            <button
              type="button"
              style={{
                flex: 1,
                padding: compact ? '7px' : '9px',
                border: 'none',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: role === 'TEACHER' ? '700' : '500',
                background: role === 'TEACHER' ? '#ffffff' : 'transparent',
                color: role === 'TEACHER' ? '#1d4ed8' : '#ffffff',
              }}
              onClick={() => { setRole('TEACHER'); setError(''); }}
            >
              선생님
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            {role === 'STUDENT' ? (
              <>
                <div style={{ marginBottom: compact ? '8px' : '10px' }}>
                  <AutocompleteInput
                    placeholder="학교명"
                    value={schoolName}
                    onChange={handleSchoolChange}
                    options={schoolOptions.map((item) => ({
                      id: item.id,
                      label: item.name,
                    }))}
                    filterMode="none"
                    onSelectOption={(opt) => {
                      setSchoolName(opt.label);
                      setSelectedSchoolId(opt.id);
                      setSchoolOptions([]);
                      if (gradYearRef.current) gradYearRef.current.focus();
                    }}
                    style={inputStyle}
                    required
                  />
                </div>

                <div style={{ marginBottom: compact ? '8px' : '10px' }}>
                  <AutocompleteInput
                    inputRef={gradYearRef}
                    inputMode="numeric"
                    maxLength={4}
                    placeholder="졸업년도 4자리"
                    value={gradYear}
                    onChange={handleGradYearChange}
                    options={dbGradYears}
                    filterMode="prefix"
                    onSelectOption={(opt) => {
                      const yearStr = String(opt.label).replace(/[^0-9]/g, '').slice(0, 4);
                      setGradYear(yearStr);
                      if (yearStr.length === 4 && studentNameRef.current) {
                        studentNameRef.current.focus();
                      }
                    }}
                    style={inputStyle}
                    required
                  />
                </div>

                <div style={{ marginBottom: compact ? '8px' : '10px' }}>
                  <input
                    ref={studentNameRef}
                    type="text"
                    placeholder="성명"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    style={inputStyle}
                    required
                  />
                </div>

                <div style={{ marginBottom: compact ? '8px' : '10px' }}>
                  <input
                    type="password"
                    placeholder="비밀번호 (첫 로그인/신규가입은 비워두기)"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    style={inputStyle}
                    autoComplete="current-password"
                  />
                </div>
              </>
            ) : (
              <>
                <div style={{ marginBottom: compact ? '8px' : '10px' }}>
                  <AutocompleteInput
                    placeholder="기관/학교명"
                    value={schoolName}
                    onChange={handleSchoolChange}
                    options={schoolOptions.map((item) => ({
                      id: item.id,
                      label: item.name,
                    }))}
                    filterMode="none"
                    onSelectOption={(opt) => {
                      setSchoolName(opt.label);
                      setSelectedSchoolId(opt.id);
                      setSchoolOptions([]);
                      if (teacherNameRef.current) teacherNameRef.current.focus();
                    }}
                    style={inputStyle}
                    required
                  />
                </div>

                <div style={{ marginBottom: compact ? '8px' : '10px' }}>
                  <input
                    ref={teacherNameRef}
                    type="text"
                    placeholder="성명"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    style={inputStyle}
                    required
                  />
                </div>

                <div style={{ marginBottom: compact ? '8px' : '10px' }}>
                  <AutocompleteInput
                    placeholder="과목"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    options={subjectOptions}
                    filterMode="includes"
                    onSelectOption={(opt) => setSubject(opt.label)}
                    style={inputStyle}
                    required
                  />
                </div>
              </>
            )}

            {error && <p style={{ margin: '0 0 8px', color: '#7f1d1d', fontSize: 13 }}>{error}</p>}
            <button
              ref={submitBtnRef}
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                padding: compact ? '10px' : '12px',
                marginTop: '4px',
                borderRadius: '10px',
                border: 'none',
                background: '#1d4ed8',
                color: '#ffffff',
                fontSize: '15px',
                fontWeight: '700',
                cursor: 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? '처리 중...' : '로그인 / 가입'}
            </button>
          </form>
        </div>
      </div>

      {showTerms && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 100,
            padding: '16px',
          }}
        >
          <div
            style={{
              background: '#fff',
              color: '#0f172a',
              padding: '22px',
              width: '100%',
              maxWidth: '340px',
              borderRadius: '14px',
              maxHeight: '85vh',
              overflowY: 'auto',
            }}
          >
            <h3 style={{ marginTop: 0, marginBottom: '10px' }}>
              {pending?.kind === 'first_password' ? '첫 비밀번호 설정' : '이용약관 동의'}
            </h3>
            {termsContent && (
              <textarea
                value={termsContent}
                readOnly
                style={{
                  width: '100%',
                  height: '150px',
                  boxSizing: 'border-box',
                  resize: 'none',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  padding: '10px',
                  fontSize: '13px',
                  marginBottom: '10px',
                }}
              />
            )}

            <input
              type="password"
              placeholder="비밀번호 (8자 이상, 문자·숫자·특수문자)"
              value={passwordSetup}
              onChange={(e) => setPasswordSetup(e.target.value)}
              autoComplete="new-password"
              style={{ ...inputStyle, marginBottom: '8px', border: '1px solid #cbd5e1' }}
            />
            <input
              type="password"
              placeholder="비밀번호 확인"
              value={passwordSetup2}
              onChange={(e) => setPasswordSetup2(e.target.value)}
              autoComplete="new-password"
              style={{ ...inputStyle, marginBottom: '8px', border: '1px solid #cbd5e1' }}
            />

            {error && <p style={{ margin: '0 0 8px', color: '#b91c1c', fontSize: 13 }}>{error}</p>}

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                onClick={closeTerms}
                disabled={loading}
                style={{
                  flex: 1,
                  padding: '10px',
                  marginTop: '2px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  color: '#334155',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleAgreeTerms}
                disabled={loading}
                style={{
                  flex: 1,
                  padding: '10px',
                  marginTop: '2px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#2563eb',
                  color: '#fff',
                  fontWeight: '700',
                  cursor: 'pointer',
                  opacity: loading ? 0.7 : 1,
                }}
              >
                {loading ? '처리 중...' : (pending?.kind === 'first_password' ? '설정하고 계속' : '동의하고 계속')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
