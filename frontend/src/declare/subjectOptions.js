export const DEFAULT_SUBJECTS = [
  '국어',
  '수학',
  '사회',
  '과학',
  '영어',
  '역사',
  '체육',
];

export const COMMON_SUBJECT = '공통';

export function buildSubjectOptions(dbSubjects = []) {
  const seen = new Set();
  const ordered = [];

  const pushUnique = (raw) => {
    const value = String(raw ?? '').trim();
    if (!value || value === COMMON_SUBJECT) return;

    const key = value.toLowerCase();
    if (seen.has(key)) return;

    seen.add(key);
    ordered.push(value);
  };

  DEFAULT_SUBJECTS.forEach(pushUnique);
  (Array.isArray(dbSubjects) ? dbSubjects : []).forEach(pushUnique);

  ordered.push(COMMON_SUBJECT);
  return ordered;
}

