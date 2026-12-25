function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function isPg(err) {
  return err && typeof err.code === 'string' && typeof err.severity === 'string';
}

function pgStatus(err) {
  switch (err.code) {
    case '23505': return 409;
    case '23503':
    case '23514':
    case '22P02':
    case '22001':
    case '22007':
    case '22008':
    case '22P05':
    case '23502': return 400;
    case '40001':
    case '40P01': return 409;
    default: return 500;
  }
}

function publicMessage(err) {
  if (err && err.publicMessage) return err.publicMessage;
  if (err && err.status && err.status < 500) return err.message || '요청을 처리할 수 없습니다.';
  if (isPg(err)) {
    const status = pgStatus(err);
    if (status === 409) return '요청이 충돌했습니다. 다시 시도해 주세요.';
    if (status === 400) return '요청 값이 올바르지 않습니다.';
  }
  return '서버 오류가 발생했습니다.';
}

function errorStatus(err) {
  if (err && err.status) return err.status;
  if (isPg(err)) return pgStatus(err);
  return 500;
}

module.exports = { httpError, isPg, pgStatus, publicMessage, errorStatus };
