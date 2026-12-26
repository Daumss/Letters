--
-- PostgreSQL database dump
--

\restrict wozGPwDmbN0gtIvXone94oEGPyClfkR4Vsh47fgXRqQIOmLPf6dmYsoAi2jdy6F

-- Dumped from database version 18.7
-- Dumped by pg_dump version 18.7

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: invitations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.invitations (
    id integer NOT NULL,
    school_id integer NOT NULL,
    student_id integer,
    invited_from integer,
    is_rejected boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    token_hash text NOT NULL,
    purpose text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    used_at timestamp with time zone,
    created_by integer,
    target_student_id integer,
    target_teacher_id integer,
    CONSTRAINT invitations_purpose_check CHECK ((purpose = ANY (ARRAY['invite'::text, 'password_reset'::text, 'onboard'::text])))
);


--
-- Name: invitations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.invitations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: invitations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.invitations_id_seq OWNED BY public.invitations.id;


--
-- Name: letter_drafts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letter_drafts (
    id integer NOT NULL,
    user_id integer NOT NULL,
    title text,
    contents text DEFAULT ''::text NOT NULL,
    media text[] DEFAULT '{}'::text[],
    recipients jsonb DEFAULT '[]'::jsonb NOT NULL,
    is_school_letter boolean DEFAULT false NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP
);


--
-- Name: letter_drafts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.letter_drafts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.letter_drafts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: letter_edits; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letter_edits (
    id integer NOT NULL,
    letter_id integer NOT NULL,
    edited_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    title text,
    contents text NOT NULL
);


--
-- Name: letter_edits_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.letter_edits ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.letter_edits_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: letter_recipients; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letter_recipients (
    letter_id integer NOT NULL,
    recipient_id integer NOT NULL,
    recipient_name character varying(17) NOT NULL,
    is_student boolean NOT NULL
);


--
-- Name: letters; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.letters (
    id integer NOT NULL,
    sender_id integer,
    sender_name character varying(17) NOT NULL,
    is_student boolean NOT NULL,
    sender_school_id integer NOT NULL,
    sender_school_name character varying(22),
    sender_graduation_year smallint,
    title text,
    contents text NOT NULL,
    media text[],
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    reply_to integer,
    is_school_letter boolean DEFAULT false NOT NULL,
    deleted_edit_history boolean DEFAULT false NOT NULL
);


--
-- Name: letters_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.letters_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: letters_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.letters_id_seq OWNED BY public.letters.id;


--
-- Name: push_subscriptions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.push_subscriptions (
    id integer NOT NULL,
    user_role character varying(8) NOT NULL,
    user_id integer NOT NULL,
    endpoint text NOT NULL,
    p256dh text NOT NULL,
    auth text NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


--
-- Name: push_subscriptions_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.push_subscriptions ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.push_subscriptions_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);


--
-- Name: schools; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.schools (
    id integer NOT NULL,
    name character varying(22) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    icon bytea,
    admin_settings jsonb DEFAULT '{}'::jsonb
);


--
-- Name: schools_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.schools_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: schools_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.schools_id_seq OWNED BY public.schools.id;


--
-- Name: students; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.students (
    id integer NOT NULL,
    school_id integer NOT NULL,
    grad_year smallint NOT NULL,
    name character varying(17) NOT NULL,
    photo_url text,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    terms timestamp with time zone,
    is_admin boolean DEFAULT false NOT NULL,
    photo_blob bytea,
    password_hash text,
    password_updated_at timestamp with time zone,
    auth_version integer DEFAULT 0 NOT NULL,
    is_global_admin boolean DEFAULT false NOT NULL
);


--
-- Name: students_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.students_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: students_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.students_id_seq OWNED BY public.students.id;


--
-- Name: teacher_schools; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.teacher_schools (
    teacher_id integer NOT NULL,
    school_id integer NOT NULL
);


--
-- Name: teachers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.teachers (
    id integer NOT NULL,
    name character varying(17) NOT NULL,
    created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
    subject character varying(20),
    terms timestamp with time zone,
    photo_url text,
    photo_blob bytea,
    auth_version integer DEFAULT 0 NOT NULL,
    is_global_admin boolean DEFAULT false NOT NULL
);


--
-- Name: teachers_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.teachers_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: teachers_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.teachers_id_seq OWNED BY public.teachers.id;


--
-- Name: invitations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations ALTER COLUMN id SET DEFAULT nextval('public.invitations_id_seq'::regclass);


--
-- Name: letters id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters ALTER COLUMN id SET DEFAULT nextval('public.letters_id_seq'::regclass);


--
-- Name: schools id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schools ALTER COLUMN id SET DEFAULT nextval('public.schools_id_seq'::regclass);


--
-- Name: students id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students ALTER COLUMN id SET DEFAULT nextval('public.students_id_seq'::regclass);


--
-- Name: teachers id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teachers ALTER COLUMN id SET DEFAULT nextval('public.teachers_id_seq'::regclass);


--
-- Name: invitations invitations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_pkey PRIMARY KEY (id);


--
-- Name: letter_drafts letter_drafts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_drafts
    ADD CONSTRAINT letter_drafts_pkey PRIMARY KEY (id);


--
-- Name: letter_drafts letter_drafts_user_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_drafts
    ADD CONSTRAINT letter_drafts_user_id_key UNIQUE (user_id);


--
-- Name: letter_edits letter_edits_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_edits
    ADD CONSTRAINT letter_edits_pkey PRIMARY KEY (id);


--
-- Name: letter_recipients letter_recipients_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_recipients
    ADD CONSTRAINT letter_recipients_pkey PRIMARY KEY (letter_id, recipient_id, is_student);


--
-- Name: letters letters_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_pkey PRIMARY KEY (id);


--
-- Name: push_subscriptions push_subscriptions_endpoint_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_endpoint_key UNIQUE (endpoint);


--
-- Name: push_subscriptions push_subscriptions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.push_subscriptions
    ADD CONSTRAINT push_subscriptions_pkey PRIMARY KEY (id);


--
-- Name: schools schools_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.schools
    ADD CONSTRAINT schools_pkey PRIMARY KEY (id);


--
-- Name: students students_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_pkey PRIMARY KEY (id);


--
-- Name: teacher_schools teacher_schools_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teacher_schools
    ADD CONSTRAINT teacher_schools_pkey PRIMARY KEY (teacher_id, school_id);


--
-- Name: teachers teachers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teachers
    ADD CONSTRAINT teachers_pkey PRIMARY KEY (id);


--
-- Name: idx_invitations_expires_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invitations_expires_at ON public.invitations USING btree (expires_at);


--
-- Name: idx_invitations_school_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invitations_school_id ON public.invitations USING btree (school_id);


--
-- Name: idx_invitations_target_student_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_invitations_target_student_id ON public.invitations USING btree (target_student_id);


--
-- Name: idx_letter_recipients_recipient_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_letter_recipients_recipient_id ON public.letter_recipients USING btree (recipient_id);


--
-- Name: idx_letters_sender_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_letters_sender_id ON public.letters USING btree (sender_id);


--
-- Name: idx_schools_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_schools_name ON public.schools USING btree (name);


--
-- Name: idx_students_sort; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_students_sort ON public.students USING btree (school_id, grad_year, name);


--
-- Name: idx_teacher_schools_school_id; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_teacher_schools_school_id ON public.teacher_schools USING btree (school_id);


--
-- Name: idx_teachers_name; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_teachers_name ON public.teachers USING btree (name);


--
-- Name: invitations_token_hash_uidx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX invitations_token_hash_uidx ON public.invitations USING btree (token_hash);


--
-- Name: invitations invitations_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.students(id) ON DELETE SET NULL;


--
-- Name: invitations invitations_invited_from_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_invited_from_fkey FOREIGN KEY (invited_from) REFERENCES public.students(id) ON DELETE CASCADE;


--
-- Name: invitations invitations_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE CASCADE;


--
-- Name: invitations invitations_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_student_id_fkey FOREIGN KEY (student_id) REFERENCES public.students(id) ON DELETE SET NULL;


--
-- Name: invitations invitations_target_student_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.invitations
    ADD CONSTRAINT invitations_target_student_id_fkey FOREIGN KEY (target_student_id) REFERENCES public.students(id) ON DELETE CASCADE;


--
-- Name: letter_edits letter_edits_letter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_edits
    ADD CONSTRAINT letter_edits_letter_id_fkey FOREIGN KEY (letter_id) REFERENCES public.letters(id) ON DELETE CASCADE;


--
-- Name: letter_recipients letter_recipients_letter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letter_recipients
    ADD CONSTRAINT letter_recipients_letter_id_fkey FOREIGN KEY (letter_id) REFERENCES public.letters(id) ON DELETE CASCADE;


--
-- Name: letters letters_reply_to_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_reply_to_fkey FOREIGN KEY (reply_to) REFERENCES public.letters(id) ON DELETE SET NULL;


--
-- Name: letters letters_sender_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.letters
    ADD CONSTRAINT letters_sender_school_id_fkey FOREIGN KEY (sender_school_id) REFERENCES public.schools(id) ON DELETE RESTRICT;


--
-- Name: students students_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.students
    ADD CONSTRAINT students_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE CASCADE;


--
-- Name: teacher_schools teacher_schools_school_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teacher_schools
    ADD CONSTRAINT teacher_schools_school_id_fkey FOREIGN KEY (school_id) REFERENCES public.schools(id) ON DELETE CASCADE;


--
-- Name: teacher_schools teacher_schools_teacher_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.teacher_schools
    ADD CONSTRAINT teacher_schools_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES public.teachers(id) ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict wozGPwDmbN0gtIvXone94oEGPyClfkR4Vsh47fgXRqQIOmLPf6dmYsoAi2jdy6F

