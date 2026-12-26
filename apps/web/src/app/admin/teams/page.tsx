'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type { TeamDto } from '@krikbuzz/contracts';
import { Alert, EmptyState, ErrorState, InlineError, Skeleton } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Input, Label, Select, Textarea } from '@/components/ui/input';
import { AdminPageHeader } from '@/components/admin/admin-ui';
import { TeamCrest } from '@/components/match/team-crest';
import { apiFetch, errorMessage } from '@/lib/api';
import { useAdminTeamsQuery } from '@/lib/api-hooks';
import { cn } from '@/lib/utils';

const LOGO_KEYS = ['hawks', 'dynamos', 'nomads', 'cobras', 'comets', 'falcons'] as const;

const teamFormSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60, 'Name is too long'),
  shortName: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2,5}$/, 'Short name must be 2–5 letters')
    .transform((value) => value.toUpperCase()),
  primaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour such as #132B49'),
  secondaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour such as #F2B441'),
  description: z
    .string()
    .trim()
    .min(10, 'Description must be at least 10 characters')
    .max(600, 'Description is too long'),
  logoKey: z.enum(LOGO_KEYS),
  homeVenue: z.string().trim().max(120, 'Venue is too long').optional(),
});

type TeamFormInput = z.input<typeof teamFormSchema>;
type TeamFormOutput = z.output<typeof teamFormSchema>;

const EMPTY_TEAM: TeamFormInput = {
  name: '',
  shortName: '',
  primaryColor: '#132B49',
  secondaryColor: '#24895F',
  description: '',
  logoKey: 'hawks',
  homeVenue: '',
};

function logoKeyFromPath(logo: string): (typeof LOGO_KEYS)[number] {
  const match = /\/logos\/([a-z]+)\.svg/.exec(logo);
  const key = match?.[1];
  return LOGO_KEYS.includes(key as (typeof LOGO_KEYS)[number]) ? (key as (typeof LOGO_KEYS)[number]) : 'hawks';
}

export default function AdminTeamsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminTeamsQuery();
  const teams = data?.teams ?? [];

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<TeamDto | null>(null);
  const [deleting, setDeleting] = React.useState<TeamDto | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);

  const form = useForm<TeamFormInput, unknown, TeamFormOutput>({
    resolver: zodResolver(teamFormSchema),
    defaultValues: EMPTY_TEAM,
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['teams'] }),
    ]);
  };

  const openCreate = () => {
    setEditing(null);
    form.reset({ ...EMPTY_TEAM });
    setFormOpen(true);
  };

  const openEdit = (team: TeamDto) => {
    setEditing(team);
    form.reset({
      name: team.name,
      shortName: team.shortName,
      primaryColor: team.primaryColor,
      secondaryColor: team.secondaryColor,
      description: team.description,
      logoKey: logoKeyFromPath(team.logo),
      homeVenue: team.homeVenue ?? '',
    });
    setFormOpen(true);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    const payload = {
      name: values.name,
      shortName: values.shortName.toUpperCase(),
      primaryColor: values.primaryColor,
      secondaryColor: values.secondaryColor,
      description: values.description,
      logoKey: values.logoKey,
      ...(values.homeVenue ? { homeVenue: values.homeVenue } : {}),
    };
    try {
      if (editing) {
        await apiFetch(`/api/admin/teams/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body: payload });
        toast.success(`${payload.name} updated`);
      } else {
        await apiFetch('/api/admin/teams', { method: 'POST', body: payload });
        toast.success(`${payload.name} created`);
      }
      setFormOpen(false);
      await invalidate();
    } catch (submitError) {
      form.setError('root', { message: errorMessage(submitError) });
    }
  });

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await apiFetch(`/api/admin/teams/${encodeURIComponent(deleting.id)}`, { method: 'DELETE' });
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      await invalidate();
    } catch (deleteFailure) {
      setDeleteError(errorMessage(deleteFailure));
    } finally {
      setDeleteBusy(false);
    }
  };

  const { errors, isSubmitting } = form.formState;
  const logoPreviewKey = form.watch('logoKey');
  const primaryPreview = form.watch('primaryColor');
  const secondaryPreview = form.watch('secondaryColor');

  return (
    <div>
      <AdminPageHeader
        title="Teams"
        description="Create and edit synthetic franchises. Crests are chosen from the original Krikbuzz logo set. Teams with players or matches cannot be deleted."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden />
              {isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Button accent size="sm" onClick={openCreate}>
              <Plus aria-hidden /> Add team
            </Button>
          </>
        }
      />

      {isError && !data ? (
        <ErrorState title="We could not load teams" message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton className="h-80 w-full" />
      ) : teams.length === 0 ? (
        <EmptyState
          title="No teams yet"
          description="Add the first franchise with the button above, or run the database seed."
        />
      ) : (
        <Card>
          <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
            <div className="table-scroll">
              <table className="kb-table min-w-[760px]">
                <caption className="sr-only">Teams</caption>
                <thead>
                  <tr>
                    <th scope="col">Team</th>
                    <th scope="col">Short</th>
                    <th scope="col">Colours</th>
                    <th scope="col" className="text-right">
                      Players
                    </th>
                    <th scope="col">Crest</th>
                    <th scope="col" className="text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {teams.map((team) => (
                    <tr key={team.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <TeamCrest team={team} size="md" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold leading-tight">{team.name}</p>
                            <p className="text-[11px] text-muted-foreground">
                              <span className="font-mono">{team.slug}</span>
                              {team.homeVenue ? ` · ${team.homeVenue}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="font-semibold">{team.shortName}</span>
                      </td>
                      <td>
                        <div className="flex items-center gap-1.5">
                          <span
                            className="size-5 rounded border border-border"
                            style={{ backgroundColor: team.primaryColor }}
                            title={team.primaryColor}
                          />
                          <span
                            className="size-5 rounded border border-border"
                            style={{ backgroundColor: team.secondaryColor }}
                            title={team.secondaryColor}
                          />
                          <span className="ml-1 font-mono text-[11px] text-muted-foreground">{team.primaryColor}</span>
                        </div>
                      </td>
                      <td className="text-right tabular-nums">{team.playerCount ?? '—'}</td>
                      <td className="font-mono text-[11px] text-muted-foreground">{team.logo}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button asChild variant="ghost" size="icon-sm" aria-label={`Open ${team.name} public page`}>
                            <Link href={`/teams/${team.slug}`}>
                              <ExternalLink aria-hidden />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${team.name}`}
                            onClick={() => openEdit(team)}
                          >
                            <Pencil aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${team.name}`}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleting(team);
                            }}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      <Dialog open={formOpen} onOpenChange={(open) => (isSubmitting ? undefined : setFormOpen(open))}>
        <DialogContent
          title={editing ? `Edit ${editing.name}` : 'Add a team'}
          description="All fields are validated on the client and again by the API. The crest is picked from the original Krikbuzz logo set."
        >
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {errors.root?.message ? <Alert variant="error">{errors.root.message}</Alert> : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]">
              <div className="space-y-1.5">
                <Label htmlFor="team-name">Team name</Label>
                <Input
                  id="team-name"
                  aria-invalid={Boolean(errors.name)}
                  {...form.register('name')}
                  placeholder="Harbour City Hawks"
                />
                {errors.name ? <InlineError message={errors.name.message ?? 'Enter a team name'} /> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="team-short">Short name</Label>
                <Input
                  id="team-short"
                  aria-invalid={Boolean(errors.shortName)}
                  {...form.register('shortName')}
                  placeholder="HCH"
                  maxLength={5}
                  className="uppercase"
                />
                {errors.shortName ? <InlineError message={errors.shortName.message ?? 'Enter a short name'} /> : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="team-description">Description</Label>
              <Textarea
                id="team-description"
                rows={3}
                aria-invalid={Boolean(errors.description)}
                {...form.register('description')}
                placeholder="A short description of the franchise (10–600 characters)."
              />
              {errors.description ? (
                <InlineError message={errors.description.message ?? 'Enter a description'} />
              ) : null}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="team-primary">Primary colour</Label>
                <div className="flex items-center gap-2">
                  <span
                    className="size-9 shrink-0 rounded-md border border-border"
                    style={{ backgroundColor: /^#[0-9a-fA-F]{6}$/.test(primaryPreview) ? primaryPreview : '#132B49' }}
                    aria-hidden
                  />
                  <Input
                    id="team-primary"
                    aria-invalid={Boolean(errors.primaryColor)}
                    {...form.register('primaryColor')}
                    placeholder="#132B49"
                  />
                </div>
                {errors.primaryColor ? (
                  <InlineError message={errors.primaryColor.message ?? 'Use a hex colour'} />
                ) : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="team-secondary">Secondary colour</Label>
                <div className="flex items-center gap-2">
                  <span
                    className="size-9 shrink-0 rounded-md border border-border"
                    style={{
                      backgroundColor: /^#[0-9a-fA-F]{6}$/.test(secondaryPreview) ? secondaryPreview : '#24895F',
                    }}
                    aria-hidden
                  />
                  <Input
                    id="team-secondary"
                    aria-invalid={Boolean(errors.secondaryColor)}
                    {...form.register('secondaryColor')}
                    placeholder="#24895F"
                  />
                </div>
                {errors.secondaryColor ? (
                  <InlineError message={errors.secondaryColor.message ?? 'Use a hex colour'} />
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="team-logo">Crest</Label>
                <Select id="team-logo" {...form.register('logoKey')}>
                  {LOGO_KEYS.map((key) => (
                    <option key={key} value={key}>
                      {key.charAt(0).toUpperCase() + key.slice(1)}
                    </option>
                  ))}
                </Select>
                <div className="flex items-center gap-2 pt-1">
                  <img
                    src={`/logos/${logoPreviewKey}.svg`}
                    alt=""
                    className="size-10 rounded-full bg-card ring-1 ring-border"
                  />
                  <span className="font-mono text-[11px] text-muted-foreground">/logos/{logoPreviewKey}.svg</span>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="team-venue">Home venue (optional)</Label>
                <Input
                  id="team-venue"
                  aria-invalid={Boolean(errors.homeVenue)}
                  {...form.register('homeVenue')}
                  placeholder="Harbour Oval (Simulated)"
                />
                {errors.homeVenue ? <InlineError message={errors.homeVenue.message ?? 'Venue is too long'} /> : null}
              </div>
            </div>

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={isSubmitting}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" accent disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {isSubmitting ? 'Saving…' : editing ? 'Save changes' : 'Create team'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => (deleteBusy ? undefined : !open && setDeleting(null))}>
        <DialogContent
          title={`Delete ${deleting?.name ?? 'team'}?`}
          description="This permanently removes the team. The API refuses to delete teams that have players or matches attached."
        >
          {deleteError ? (
            <Alert variant="error" className="mb-3">
              {deleteError}
            </Alert>
          ) : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={deleteBusy}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="button" variant="destructive" onClick={() => void confirmDelete()} disabled={deleteBusy}>
              {deleteBusy ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
              {deleteBusy ? 'Deleting…' : 'Delete team'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
