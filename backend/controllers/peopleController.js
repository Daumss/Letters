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
  const active = await InvitationModel.listPendingForSchool(req.user.schoolId);
  const invites = active.filter((i) => i.purpose === 'invite');
  if (invites.length >= 20) throw httpError(409, '대기 중인 초대 링크가 너무 많습니다. 기존 링크를 무효화해 주세요.');
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const { id } = await InvitationModel.createInvite({
    schoolId: req.user.schoolId,
    invitedFrom: req.user.id,
    tokenHash: hashToken(token),
    expiresAt,
  });
  const path = `/invitation#token=${encodeURIComponent(token)}`;
  const origin = getPublicOrigin();
  res.status(201).json({ id, token, path, url: origin ? `${origin}${path}` : path, expiresAt });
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
