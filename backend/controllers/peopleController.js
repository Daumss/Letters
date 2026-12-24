const pool = require('../config/db');
const UserModel = require('../models/userModel');
const InvitationModel = require('../models/invitationModel');

exports.listPeople = async (req, res) => {
  if (req.user.role !== 'STUDENT') {
    return res.status(403).json({ error: '학생만 사람 목록을 볼 수 있습니다.' });
  }
  try {
    res.json(await UserModel.listPeople(req.user));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '목록 조회 실패' });
  }
};

exports.createInvitation = async (req, res) => {
  if (req.user.role !== 'STUDENT') {
    return res.status(403).json({ error: '학생만 초대할 수 있습니다.' });
  }
  try {
    const { id } = await InvitationModel.create(req.user.schoolId, req.user.id);
    res.status(201).json({ id, path: `/invitation?id=${id}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '초대 링크 생성 실패' });
  }
};

exports.invalidateInvitation = async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `DELETE FROM invitations
       WHERE id = $1 AND school_id = $2 AND (invited_from = $3 OR student_id = $3)`,
      [req.params.id, req.user.schoolId, req.user.id]
    );
    if (!rowCount) return res.status(404).json({ error: '무효화할 초대장을 찾을 수 없습니다.' });
    res.json({ status: 'SUCCESS' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: '초대 링크 무효화 실패' });
  }
};
