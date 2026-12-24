const ENV_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

async function resolvePublicKey() {
  const envKey = (typeof ENV_PUBLIC_KEY === 'string' ? ENV_PUBLIC_KEY : '').trim();
  if (envKey) return envKey;
  const keyRes = await fetch('/api/push/key', { credentials: 'include' });
  const { publicKey } = await keyRes.json();
  return publicKey || null;
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

async function subscribe(reg) {
  const publicKey = await resolvePublicKey();
  if (!publicKey) return { ok: false, error: '서버에 VAPID 공개키가 설정되지 않았습니다.' };

  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey)
    });
  }
  const res = await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(sub.toJSON())
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    return { ok: false, error: data.error || '푸시 구독 등록 실패' };
  }
  return { ok: true };
}

export async function enablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    window.alert('이 브라우저는 웹 푸시를 지원하지 않습니다.');
    return false;
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    window.alert('알림 권한이 거부되었습니다. 브라우저 설정에서 허용해 주세요.');
    return false;
  }
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    const result = await subscribe(reg);
    if (!result.ok) {
      window.alert(result.error);
      return false;
    }
    window.alert('알림이 설정되었습니다.');
    return true;
  } catch (err) {
    console.error(err);
    window.alert(`알림 설정 실패: ${err.message}`);
    return false;
  }
}

export async function syncPushIfGranted() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    await subscribe(reg);
  } catch (err) {
    console.error('푸시 동기화 실패:', err);
  }
}
