import {
  PROJECT_CATEGORIES,
  ProjectInput,
  ProjectPatch,
  type Project,
  type ProjectCategory,
} from '@jasdev/contracts';
import { useState, type FormEvent, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Input, Label, Select, Textarea } from '@/components/ui/input';

/** The fields the dashboard edits. Case-study extras (metrics, images...) are left as they are. */
type Values = {
  title: string;
  slug: string;
  summary: string;
  role: string;
  category: ProjectCategory;
  year: string;
  stack: string;
  highlights: string;
  live: string;
  repo: string;
  featured: boolean;
};

const toValues = (p?: Project): Values => ({
  title: p?.title ?? '',
  slug: p?.slug ?? '',
  summary: p?.summary ?? '',
  role: p?.role ?? '',
  category: p?.category ?? 'web',
  year: String(p?.year ?? new Date().getFullYear()),
  stack: p?.stack.join(', ') ?? '',
  highlights: p?.highlights.join('\n') ?? '',
  live: p?.links.live ?? '',
  repo: p?.links.repo ?? '',
  featured: p?.featured ?? false,
});

const list = (s: string, sep: RegExp) =>
  s
    .split(sep)
    .map((x) => x.trim())
    .filter(Boolean);

function toInput(v: Values, existingLinks: Project['links'] = {}) {
  const links: Project['links'] = { ...existingLinks };
  delete links.live;
  delete links.repo;
  if (v.live.trim()) links.live = v.live.trim();
  if (v.repo.trim()) links.repo = v.repo.trim();
  return {
    title: v.title.trim(),
    slug: v.slug.trim(),
    summary: v.summary.trim(),
    role: v.role.trim(),
    category: v.category,
    year: Number(v.year),
    stack: list(v.stack, /,/),
    highlights: list(v.highlights, /\n/),
    links,
    featured: v.featured,
  };
}

/** JSON with object keys sorted, so `{a, b}` and `{b, a}` compare equal. */
const stable = (value: unknown): string =>
  JSON.stringify(value, (_k, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

/** Only the fields that changed (the slug is immutable). */
export function diffPatch(original: Project, v: Values): Record<string, unknown> {
  const { slug: _slug, ...next } = toInput(v, original.links);
  const patch: Record<string, unknown> = {};
  for (const [k, value] of Object.entries(next)) {
    if (stable(value) !== stable(original[k as keyof Project])) patch[k] = value;
  }
  return patch;
}

type Errors = Partial<Record<keyof Values | 'form', string>>;

function issuesToErrors(issues: { path: PropertyKey[]; message: string }[]): Errors {
  const errors: Errors = {};
  for (const issue of issues) {
    const [first, second] = issue.path;
    const key = (first === 'links' ? second : first) as keyof Values | undefined;
    errors[key ?? 'form'] ??= issue.message;
  }
  return errors;
}

type Props =
  | {
      mode: 'create';
      readOnly?: boolean;
      onSubmit: (input: ProjectInput) => Promise<unknown>;
    }
  | {
      mode: 'edit';
      project: Project;
      readOnly?: boolean;
      onSubmit: (patch: ProjectPatch) => Promise<unknown>;
    };

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error: string | undefined;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

/** Create/edit form, validated client-side with the same zod contracts the services enforce. */
export function ProjectForm(props: Props) {
  const original = props.mode === 'edit' ? props.project : undefined;
  const [values, setValues] = useState<Values>(() => toValues(original));
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const disabled = props.readOnly || submitting;

  const set =
    <K extends keyof Values>(key: K) =>
    (value: Values[K]) =>
      setValues((v) => ({ ...v, [key]: value }));

  const a11y = (key: keyof Values) => ({
    id: key,
    name: key,
    disabled,
    'aria-invalid': errors[key] ? true : undefined,
    'aria-describedby': errors[key] ? `${key}-error` : undefined,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (props.readOnly) return;
    setErrors({});
    let send: () => Promise<unknown>;
    if (props.mode === 'create') {
      const parsed = ProjectInput.safeParse(toInput(values));
      if (!parsed.success) return setErrors(issuesToErrors(parsed.error.issues));
      send = () => props.onSubmit(parsed.data);
    } else {
      const patch = diffPatch(props.project, values);
      if (Object.keys(patch).length === 0) return setErrors({ form: 'Nothing changed yet.' });
      const parsed = ProjectPatch.safeParse(patch);
      if (!parsed.success) return setErrors(issuesToErrors(parsed.error.issues));
      send = () => props.onSubmit(parsed.data);
    }
    setSubmitting(true);
    try {
      await send();
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-label="Project">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="title" label="Title" error={errors.title}>
          <Input
            {...a11y('title')}
            value={values.title}
            onChange={(e) => set('title')(e.target.value)}
          />
        </Field>
        <Field
          id="slug"
          label="Slug"
          error={errors.slug}
          hint={
            props.mode === 'edit'
              ? 'The slug is permanent (it is the URL).'
              : 'lowercase-kebab-case'
          }
        >
          <Input
            {...a11y('slug')}
            disabled={disabled || props.mode === 'edit'}
            value={values.slug}
            onChange={(e) => set('slug')(e.target.value)}
          />
        </Field>
      </div>
      <Field id="summary" label="Summary" error={errors.summary}>
        <Textarea
          {...a11y('summary')}
          value={values.summary}
          onChange={(e) => set('summary')(e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field id="role" label="Role" error={errors.role}>
          <Input
            {...a11y('role')}
            value={values.role}
            onChange={(e) => set('role')(e.target.value)}
          />
        </Field>
        <Field id="category" label="Category" error={errors.category}>
          <Select
            {...a11y('category')}
            value={values.category}
            onChange={(e) => set('category')(e.target.value as ProjectCategory)}
          >
            {PROJECT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="year" label="Year" error={errors.year}>
          <Input
            {...a11y('year')}
            inputMode="numeric"
            value={values.year}
            onChange={(e) => set('year')(e.target.value)}
          />
        </Field>
      </div>
      <Field
        id="stack"
        label="Stack"
        error={errors.stack}
        hint="Comma-separated, e.g. Next.js, Postgres"
      >
        <Input
          {...a11y('stack')}
          value={values.stack}
          onChange={(e) => set('stack')(e.target.value)}
        />
      </Field>
      <Field id="highlights" label="Highlights" error={errors.highlights} hint="One per line">
        <Textarea
          {...a11y('highlights')}
          value={values.highlights}
          onChange={(e) => set('highlights')(e.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="live" label="Live URL" error={errors.live}>
          <Input
            {...a11y('live')}
            type="url"
            value={values.live}
            onChange={(e) => set('live')(e.target.value)}
          />
        </Field>
        <Field id="repo" label="Repository URL" error={errors.repo}>
          <Input
            {...a11y('repo')}
            type="url"
            value={values.repo}
            onChange={(e) => set('repo')(e.target.value)}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="featured"
          className="size-4 accent-primary"
          disabled={disabled}
          checked={values.featured}
          onChange={(e) => set('featured')(e.target.checked)}
        />
        Featured on the home page
      </label>

      {errors.form && (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {errors.form}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={disabled}>
          {submitting ? 'Saving…' : props.mode === 'create' ? 'Create project' : 'Save changes'}
        </Button>
        {props.readOnly && (
          <p className="self-center text-sm text-muted-foreground">Demo mode is read-only.</p>
        )}
      </div>
    </form>
  );
}
