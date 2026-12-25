BEGIN;

-- smallint -> integer for school ids / invitation ids
ALTER TABLE public.invitations DROP CONSTRAINT IF EXISTS invitations_school_id_fkey;
ALTER TABLE public.invitations DROP CONSTRAINT IF EXISTS invitations_student_id_fkey;
ALTER TABLE public.invitations DROP CONSTRAINT IF EXISTS invitations_invited_from_fkey;
ALTER TABLE public.students DROP CONSTRAINT IF EXISTS students_school_id_fkey;
ALTER TABLE public.teacher_schools DROP CONSTRAINT IF EXISTS teacher_schools_school_id_fkey;
ALTER TABLE public.teacher_schools DROP CONSTRAINT IF EXISTS teacher_schools_teacher_id_fkey;
ALTER TABLE public.letters DROP CONSTRAINT IF EXISTS letters_sender_school_id_fkey;

ALTER TABLE public.schools ALTER COLUMN id TYPE integer;
ALTER TABLE public.students ALTER COLUMN school_id TYPE integer;
ALTER TABLE public.teacher_schools ALTER COLUMN school_id TYPE integer;
ALTER TABLE public.letters ALTER COLUMN sender_school_id TYPE integer;
ALTER TABLE public.invitations ALTER COLUMN id TYPE integer;
ALTER TABLE public.invitations ALTER COLUMN school_id TYPE integer;
ALTER TABLE public.invitations ALTER COLUMN student_id TYPE integer;
ALTER TABLE public.invitations ALTER COLUMN invited_from TYPE integer;
ALTER TABLE public.invitations ALTER COLUMN id DROP DEFAULT;

ALTER SEQUENCE public.schools_id_seq AS integer;
ALTER SEQUENCE public.invitations_id_seq AS integer;
ALTER TABLE public.schools ALTER COLUMN id SET DEFAULT nextval('public.schools_id_seq'::regclass);
ALTER TABLE public.invitations ALTER COLUMN id SET DEFAULT nextval('public.invitations_id_seq'::regclass);

ALTER TABLE public.students
  ADD COLUMN IF NOT EXISTS password_hash text,
  ADD COLUMN IF NOT EXISTS password_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS auth_version integer NOT NULL DEFAULT 0;

ALTER TABLE public.teachers
  ADD COLUMN IF NOT EXISTS auth_version integer NOT NULL DEFAULT 0;

ALTER TABLE public.invitations
  ADD COLUMN IF NOT EXISTS token_hash text,
  ADD COLUMN IF NOT EXISTS purpose text,
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS used_at timestamptz,
  ADD COLUMN IF NOT EXISTS created_by integer,
  ADD COLUMN IF NOT EXISTS target_student_id integer;

UPDATE public.invitations
SET token_hash = md5(random()::text || clock_timestamp()::text || id::text),
    purpose = 'invite',
    expires_at = NOW(),
    used_at = NOW()
WHERE token_hash IS NULL;

ALTER TABLE public.invitations
  ALTER COLUMN token_hash SET NOT NULL,
  ALTER COLUMN purpose SET NOT NULL,
  ALTER COLUMN expires_at SET NOT NULL;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invitations_purpose_check') THEN
    ALTER TABLE public.invitations ADD CONSTRAINT invitations_purpose_check CHECK (purpose IN ('invite', 'password_reset'));
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS invitations_token_hash_uidx ON public.invitations (token_hash);
CREATE INDEX IF NOT EXISTS idx_invitations_target_student_id ON public.invitations (target_student_id);
CREATE INDEX IF NOT EXISTS idx_invitations_expires_at ON public.invitations (expires_at);

ALTER TABLE public.invitations
  ADD CONSTRAINT invitations_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE CASCADE,
  ADD CONSTRAINT invitations_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(id) ON DELETE SET NULL,
  ADD CONSTRAINT invitations_invited_from_fkey FOREIGN KEY (invited_from) REFERENCES public.students(id) ON DELETE CASCADE,
  ADD CONSTRAINT invitations_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.students(id) ON DELETE SET NULL,
  ADD CONSTRAINT invitations_target_student_id_fkey FOREIGN KEY (target_student_id) REFERENCES public.students(id) ON DELETE CASCADE;

ALTER TABLE public.students
  ADD CONSTRAINT students_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE CASCADE;
ALTER TABLE public.teacher_schools
  ADD CONSTRAINT teacher_schools_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE CASCADE,
  ADD CONSTRAINT teacher_schools_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.teachers(id) ON DELETE CASCADE;
ALTER TABLE public.letters
  ADD CONSTRAINT letters_sender_school_id_fkey FOREIGN KEY (sender_school_id) REFERENCES public.schools(id) ON DELETE RESTRICT;

COMMIT;
