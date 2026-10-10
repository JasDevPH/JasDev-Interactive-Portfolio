import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { makeProject } from '@/mocks/handlers';

import { diffPatch, ProjectForm } from './project-form';

describe('ProjectForm', () => {
  it('validates with the shared contract before calling the API', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(<ProjectForm mode="create" onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Title'), 'New thing');
    await user.type(screen.getByLabelText('Slug'), 'Not A Slug');
    await user.click(screen.getByRole('button', { name: 'Create project' }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Slug')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText(/lowercase kebab-case/)).toBeInTheDocument();
  });

  it('creates with parsed values (stack split on commas, defaults applied)', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ProjectForm mode="create" onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Title'), 'New thing');
    await user.type(screen.getByLabelText('Slug'), 'new-thing');
    await user.type(screen.getByLabelText('Summary'), 'A summary.');
    await user.type(screen.getByLabelText('Role'), 'Lead');
    await user.type(screen.getByLabelText('Stack'), 'Go, Redis ,  ');
    await user.click(screen.getByRole('button', { name: 'Create project' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        slug: 'new-thing',
        stack: ['Go', 'Redis'],
        metrics: [],
        featured: false,
      }),
    );
  });

  it('edits send only the changed fields; the slug cannot change', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const project = makeProject(1, {
      links: { live: 'https://a.example', caseStudy: 'https://c.example' },
    });
    render(<ProjectForm mode="edit" project={project} onSubmit={onSubmit} />);
    expect(screen.getByLabelText('Slug')).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Nothing changed yet.');

    await user.clear(screen.getByLabelText('Title'));
    await user.type(screen.getByLabelText('Title'), 'Better title');
    await user.click(screen.getByRole('checkbox', { name: /featured/i }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(onSubmit).toHaveBeenCalledWith({ title: 'Better title', featured: true });
  });

  it('keeps links the form does not edit (case study) when the live URL changes', () => {
    const project = makeProject(1, {
      links: { live: 'https://a.example', caseStudy: 'https://c.example' },
    });
    const values = {
      title: project.title,
      slug: project.slug,
      summary: project.summary,
      role: project.role,
      category: project.category,
      year: String(project.year),
      stack: project.stack.join(', '),
      highlights: '',
      live: 'https://b.example',
      repo: '',
      featured: false,
    };
    expect(diffPatch(project, values)).toEqual({
      links: { live: 'https://b.example', caseStudy: 'https://c.example' },
    });
  });

  it('shows the server error and keeps the input', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockRejectedValue(new Error('Catalog service unavailable'));
    render(<ProjectForm mode="edit" project={makeProject(1)} onSubmit={onSubmit} />);
    await user.type(screen.getByLabelText('Title'), '!');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Catalog service unavailable');
    expect(screen.getByLabelText('Title')).toHaveValue('Project 1!');
  });

  it('is fully disabled in demo mode', () => {
    render(<ProjectForm mode="edit" project={makeProject(1)} readOnly onSubmit={vi.fn()} />);
    expect(screen.getByLabelText('Title')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    expect(screen.getByText('Demo mode is read-only.')).toBeInTheDocument();
  });
});
