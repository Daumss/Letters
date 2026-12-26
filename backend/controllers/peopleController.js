const pool = require('../config/db');
const UserModel = require('../models/userModel');
const InvitationModel = require('../models/invitationModel');
const { randomToken, hashToken } = require('../utils/tokens');
const { getPublicOrigin } = require('../bridge/security');
const { httpError } = require('../utils/http');

exports.listPeople = async (req, res) => {
  if (req.user.role !== 'STUDENT') {
    return res.status(403).json({ error: '학생만 사람 목록을 볼 수 있습니다.' });
  }
  res.json(await UserModel.listPeople(req.user));
};

exports.createInvitation = async (req, res) => {
  if (req.user.role !== 'STUDENT') {
    return res.status(403).json({ error: '학생만 초대할 수 있습니다.' });
  }
  const role = req.body?.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
  const targetId = Number(req.body?.targetId);
  if (!Number.isInteger(targetId) || targetId <= 0) throw httpError(400, '대상 id가 필요합니다.');

  const active = await InvitationModel.listPendingForSchool(req.user.schoolId);
  const invites = active.filter((i) => i.purpose === 'invite' || i.purpose === 'onboard');
  if (invites.length >= 30) throw httpError(409, '대기 중인 링크가 너무 많습니다. 기존 링크를 무효화해 주세요.');

  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (role === 'STUDENT') {
      const st = await client.query(
        'SELECT id, terms, password_hash FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE',
        [targetId, req.user.schoolId]
      );
      if (!st.rows[0]) throw httpError(404, '해당 학교의 학생을 찾을 수 없습니다.');
      if (st.rows[0].terms && st.rows[0].password_hash) throw httpError(409, '이미 가입 완료된 학생입니다.');
    } else {
      const t = await client.query(
        `SELECT t.id, t.terms FROM teachers t JOIN teacher_schools ts ON ts.teacher_id=t.id WHERE t.id=$1 AND ts.school_id=$2 FOR UPDATE`,
        [targetId, req.user.schoolId]
      );
      if (!t.rows[0]) throw httpError(404, '해당 학교의 선생님을 찾을 수 없습니다.');
      if (t.rows[0].terms) throw httpError(409, '이미 가입 완료된 선생님입니다.');
    }
    const row = await InvitationModel.createInvite(client, {
      schoolId: req.user.schoolId,
      invitedFrom: req.user.id,
      targetStudentId: role === 'STUDENT' ? targetId : null,
      targetTeacherId: role === 'TEACHER' ? targetId : null,
      tokenHash: hashToken(token),
      expiresAt,
      purpose: 'onboard',
    });
    await client.query('COMMIT');
    const path = `/invitation#token=${encodeURIComponent(token)}`;
    const origin = getPublicOrigin();
    return res.status(201).json({ id: row.id, token, path, url: origin ? `${origin}${path}` : path, expiresAt, role, targetId });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.invalidateInvitation = async (req, res) => {
  const row = await InvitationModel.invalidateByIdForUser({
    id: Number(req.params.id),
    schoolId: req.user.schoolId,
    userId: req.user.id,
  });
  if (!row) return res.status(404).json({ error: '무효화할 초대장을 찾을 수 없습니다.' });
  res.json({ status: 'SUCCESS' });
};
