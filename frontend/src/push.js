import { apiFetch } from './api';

const ENV_PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

async function resolvePublicKey() {
  const envKey = (typeof ENV_PUBLIC_KEY === 'string' ? ENV_PUBLIC_KEY : '').trim();
  if (envKey) return envKey;
  const data = await apiFetch('/api/push/key');
  return data.publicKey || null;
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
  await apiFetch('/api/push/subscribe', {
    method: 'POST',
    body: JSON.stringify(sub.toJSON())
  });
  return { ok: true };
}

export async function enablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    alert('이 브라우저는 웹 푸시를 지원하지 않습니다.');
    return false;
  }
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') {
    alert('알림 권한이 거부되었습니다.');
    return false;
  }
  const reg = await navigator.serviceWorker.register('/sw.js');
  try {
    const result = await subscribe(reg);
    if (!result.ok) {
      alert(result.error || '푸시 구독에 실패했습니다.');
      return false;
    }
    return true;
  } catch (err) {
    console.error('푸시 구독 실패:', err);
    alert('푸시 구독에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    return false;
  }
}

export async function syncPushIfGranted() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return false;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    const result = await subscribe(reg);
    return result.ok;
  } catch (err) {
    console.warn('푸시 구독 동기화 실패:', err);
    return false;
  }
}
