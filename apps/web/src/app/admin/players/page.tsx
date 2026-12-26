'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { ExternalLink, Loader2, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import type { PlayerDto } from '@krikbuzz/contracts';
import { ROLE_LABELS } from '@krikbuzz/shared';
import { Alert, EmptyState, ErrorState, InlineError, Skeleton } from '@/components/ui/feedback';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogClose, DialogContent, DialogFooter } from '@/components/ui/dialog';
import { Input, Label, Select } from '@/components/ui/input';
import { AdminPageHeader } from '@/components/admin/admin-ui';
import { TeamCrest } from '@/components/match/team-crest';
import { apiFetch, errorMessage } from '@/lib/api';
import { useAdminPlayersQuery, useAdminTeamsQuery } from '@/lib/api-hooks';
import { cn } from '@/lib/utils';

const ROLES = ['BATTER', 'BOWLER', 'ALL_ROUNDER', 'WICKETKEEPER'] as const;
const BATTING_STYLES = ['Right-hand bat', 'Left-hand bat'] as const;

const playerFormSchema = z.object({
  teamId: z.string().trim().min(1, 'Select a team'),
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(80, 'Name is too long'),
  role: z.enum(ROLES),
  battingStyle: z.enum(BATTING_STYLES),
  bowlingStyle: z.string().trim().max(80, 'Bowling style is too long').optional(),
  jerseyNumber: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, 'Use a whole number between 1 and 99')
    .refine((value) => Number(value) >= 1 && Number(value) <= 99, 'Use a whole number between 1 and 99'),
  imageUrl: z
    .string()
    .trim()
    .max(300, 'URL is too long')
    .refine(
      (value) => value === '' || /^https?:\/\/\S+$/i.test(value),
      'Enter a full URL starting with http:// or https://',
    )
    .optional(),
});

type PlayerFormValues = z.infer<typeof playerFormSchema>;

function emptyPlayer(teamId: string): PlayerFormValues {
  return {
    teamId,
    fullName: '',
    role: 'BATTER',
    battingStyle: 'Right-hand bat',
    bowlingStyle: '',
    jerseyNumber: '',
    imageUrl: '',
  };
}

function playerToForm(player: PlayerDto): PlayerFormValues {
  return {
    teamId: player.teamId,
    fullName: player.fullName,
    role: player.role,
    battingStyle: player.battingStyle === 'Left-hand bat' ? 'Left-hand bat' : 'Right-hand bat',
    bowlingStyle: player.bowlingStyle ?? '',
    jerseyNumber: String(player.jerseyNumber),
    imageUrl: player.imageUrl ?? '',
  };
}

export default function AdminPlayersPage() {
  const queryClient = useQueryClient();
  const teamsQuery = useAdminTeamsQuery();
  const teams = teamsQuery.data?.teams ?? [];

  const [teamFilter, setTeamFilter] = React.useState('');
  const { data, isLoading, isError, error, refetch, isFetching } = useAdminPlayersQuery(teamFilter || undefined);
  const players = data?.players ?? [];

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<PlayerDto | null>(null);
  const [deleting, setDeleting] = React.useState<PlayerDto | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = React.useState(false);

  const form = useForm<PlayerFormValues>({
    resolver: zodResolver(playerFormSchema),
    defaultValues: emptyPlayer(''),
  });

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin'] }),
      queryClient.invalidateQueries({ queryKey: ['teams'] }),
    ]);
  };

  const openCreate = () => {
    setEditing(null);
    form.reset(emptyPlayer(teamFilter || teams[0]?.id || ''));
    setFormOpen(true);
  };

  const openEdit = (player: PlayerDto) => {
    setEditing(player);
    form.reset(playerToForm(player));
    setFormOpen(true);
  };

  const onSubmit = form.handleSubmit(async (values) => {
    const payload = {
      teamId: values.teamId,
      fullName: values.fullName,
      role: values.role,
      battingStyle: values.battingStyle,
      jerseyNumber: Number(values.jerseyNumber),
      ...(values.bowlingStyle ? { bowlingStyle: values.bowlingStyle } : {}),
      ...(values.imageUrl ? { imageUrl: values.imageUrl } : {}),
    };
    try {
      if (editing) {
        await apiFetch(`/api/admin/players/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body: payload });
        toast.success(`${payload.fullName} updated`);
      } else {
        await apiFetch('/api/admin/players', { method: 'POST', body: payload });
        toast.success(`${payload.fullName} added`);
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
      await apiFetch(`/api/admin/players/${encodeURIComponent(deleting.id)}`, { method: 'DELETE' });
      toast.success(`${deleting.fullName} deleted`);
      setDeleting(null);
      await invalidate();
    } catch (deleteFailure) {
      setDeleteError(errorMessage(deleteFailure));
    } finally {
      setDeleteBusy(false);
    }
  };

  const { errors, isSubmitting } = form.formState;
  const teamName = (teamId: string) => teams.find((team) => team.id === teamId);

  return (
    <div>
      <AdminPageHeader
        title="Players"
        description="Manage the synthetic player pool. Players who appear in saved matches cannot be deleted, so historical scorecards stay intact."
        actions={
          <>
            <Select
              aria-label="Filter players by team"
              value={teamFilter}
              onChange={(event) => setTeamFilter(event.target.value)}
              className="h-8 w-44 text-xs"
            >
              <option value="">All teams</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </Select>
            <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
              <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden />
              {isFetching ? 'Refreshing…' : 'Refresh'}
            </Button>
            <Button accent size="sm" onClick={openCreate} disabled={teams.length === 0}>
              <Plus aria-hidden /> Add player
            </Button>
          </>
        }
      />

      {isError && !data ? (
        <ErrorState title="We could not load players" message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : players.length === 0 ? (
        <EmptyState
          title="No players found"
          description={
            teamFilter
              ? 'This team has no players yet. Clear the filter or add a player.'
              : 'Add the first player with the button above, or run the database seed.'
          }
        />
      ) : (
        <Card>
          <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
            <div className="table-scroll">
              <table className="kb-table min-w-[780px]">
                <caption className="sr-only">Players{data ? ` (${data.total})` : ''}</caption>
                <thead>
                  <tr>
                    <th scope="col">Player</th>
                    <th scope="col">Team</th>
                    <th scope="col">Role</th>
                    <th scope="col">Batting</th>
                    <th scope="col">Bowling</th>
                    <th scope="col" className="text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {players.map((player) => (
                    <tr key={player.id}>
                      <td>
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-sm font-bold tabular-nums text-secondary-foreground">
                            {player.jerseyNumber}
                          </span>
                          <p className="font-semibold leading-tight">{player.fullName}</p>
                        </div>
                      </td>
                      <td>
                        {player.team ? (
                          <span className="inline-flex items-center gap-2 text-sm">
                            <TeamCrest team={player.team} size="xs" /> {player.team.shortName}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td>
                        <span className="text-xs font-medium">{ROLE_LABELS[player.role]}</span>
                      </td>
                      <td className="text-xs text-muted-foreground">{player.battingStyle}</td>
                      <td className="text-xs text-muted-foreground">{player.bowlingStyle ?? '—'}</td>
                      <td>
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            asChild
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Open ${player.fullName} public profile`}
                          >
                            <Link href={`/players/${player.id}`}>
                              <ExternalLink aria-hidden />
                            </Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Edit ${player.fullName}`}
                            onClick={() => openEdit(player)}
                          >
                            <Pencil aria-hidden />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Delete ${player.fullName}`}
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleting(player);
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
          title={editing ? `Edit ${editing.fullName}` : 'Add a player'}
          description="Player details are validated on the client and by the API. Jersey numbers are 1–99."
        >
          <form onSubmit={onSubmit} noValidate className="space-y-4">
            {errors.root?.message ? <Alert variant="error">{errors.root.message}</Alert> : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_7rem]">
              <div className="space-y-1.5">
                <Label htmlFor="player-name">Full name</Label>
                <Input
                  id="player-name"
                  aria-invalid={Boolean(errors.fullName)}
                  {...form.register('fullName')}
                  placeholder="Arjun Mehta"
                />
                {errors.fullName ? <InlineError message={errors.fullName.message ?? 'Enter a name'} /> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="player-jersey">Jersey #</Label>
                <Input
                  id="player-jersey"
                  inputMode="numeric"
                  aria-invalid={Boolean(errors.jerseyNumber)}
                  {...form.register('jerseyNumber')}
                  placeholder="7"
                />
                {errors.jerseyNumber ? <InlineError message={errors.jerseyNumber.message ?? 'Enter 1–99'} /> : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="player-team">Team</Label>
                <Select id="player-team" aria-invalid={Boolean(errors.teamId)} {...form.register('teamId')}>
                  <option value="">Select a team…</option>
                  {teams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name} ({team.shortName})
                    </option>
                  ))}
                </Select>
                {errors.teamId ? <InlineError message={errors.teamId.message ?? 'Select a team'} /> : null}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="player-role">Role</Label>
                <Select id="player-role" {...form.register('role')}>
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABELS[role]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="player-batting">Batting style</Label>
                <Select id="player-batting" {...form.register('battingStyle')}>
                  {BATTING_STYLES.map((style) => (
                    <option key={style} value={style}>
                      {style}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="player-bowling">Bowling style (optional)</Label>
                <Input
                  id="player-bowling"
                  aria-invalid={Boolean(errors.bowlingStyle)}
                  {...form.register('bowlingStyle')}
                  placeholder="Right-arm fast-medium"
                />
                {errors.bowlingStyle ? (
                  <InlineError message={errors.bowlingStyle.message ?? 'Bowling style is too long'} />
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="player-image">Profile image URL (optional)</Label>
              <Input
                id="player-image"
                type="url"
                aria-invalid={Boolean(errors.imageUrl)}
                {...form.register('imageUrl')}
                placeholder="https://…  (leave empty for initials avatar)"
              />
              {errors.imageUrl ? <InlineError message={errors.imageUrl.message ?? 'Enter a valid URL'} /> : null}
            </div>

            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="ghost" disabled={isSubmitting}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" accent disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {isSubmitting ? 'Saving…' : editing ? 'Save changes' : 'Add player'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleting)} onOpenChange={(open) => (deleteBusy ? undefined : !open && setDeleting(null))}>
        <DialogContent
          title={`Delete ${deleting?.fullName ?? 'player'}?`}
          description="This permanently removes the player. Players with batting, bowling or match records cannot be deleted by the API."
        >
          {deleting?.team ? (
            <p className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
              <TeamCrest team={teamName(deleting.teamId) ?? deleting.team} size="sm" />{' '}
              {teamName(deleting.teamId)?.name ?? deleting.team.name}
            </p>
          ) : null}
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
              {deleteBusy ? 'Deleting…' : 'Delete player'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
