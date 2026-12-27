'use client';

import * as React from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, ScrollText } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/feedback';
import { AdminPageHeader } from '@/components/admin/admin-ui';
import { errorMessage } from '@/lib/api';
import { useAuditLogsQuery } from '@/lib/api-hooks';
import { cn, formatDateTime } from '@/lib/utils';

const PAGE_SIZE = 25;

function MetadataDetails({
  metadata,
  requestId,
  ip,
}: {
  metadata: Record<string, unknown> | null;
  requestId: string | null;
  ip: string | null;
}) {
  if (!metadata && !requestId && !ip) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <details className="group">
      <summary className="cursor-pointer list-none text-xs font-semibold text-accent hover:underline">
        View details
      </summary>
      <div className="mt-1.5 space-y-1 text-[11px] text-muted-foreground">
        {ip ? (
          <p>
            <span className="font-semibold text-foreground">IP:</span> {ip}
          </p>
        ) : null}
        {requestId ? (
          <p className="break-all">
            <span className="font-semibold text-foreground">Request:</span>{' '}
            <span className="font-mono">{requestId}</span>
          </p>
        ) : null}
        {metadata ? (
          <dl className="max-w-xs space-y-1 rounded bg-surface p-2">
            {Object.entries(metadata).filter(([key])=>!/token|password|secret|key|cookie|authorization/i.test(key)).map(([key,value])=>(
              <div key={key} className="break-words">
                <dt className="font-medium text-foreground">{key.replace(/([A-Z])/g,' $1')}</dt>
                <dd>{Array.isArray(value) ? value.filter(v=>typeof v==='string').join(', ') :
                  value && typeof value==='object' ? Object.keys(value).join(', ') : String(value ?? 'None')}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </details>
  );
}

export default function AdminAuditLogsPage() {
  const [page, setPage] = React.useState(1);
  const { data, isLoading, isError, error, refetch, isFetching, isPlaceholderData } = useAuditLogsQuery(
    page,
    PAGE_SIZE,
  );
  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const logs = data?.logs ?? [];

  return (
    <div>
      <AdminPageHeader
        title="Audit logs"
        description="A record of administrative and security-relevant actions: simulator controls, team and player changes, sign-ins and account events."
        actions={
          <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
            <RefreshCw className={cn(isFetching && 'animate-spin')} aria-hidden />
            {isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        }
      />

      {isError && !data ? (
        <ErrorState title="We could not load audit logs" message={errorMessage(error)} onRetry={() => void refetch()} />
      ) : isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={<ScrollText className="size-5" aria-hidden />}
          title="No audit logs yet"
          description="Administrative actions such as simulator controls or team and player edits will be recorded here."
        />
      ) : (
        <>
          <Card className={cn(isPlaceholderData && 'opacity-70 transition-opacity')}>
            <CardContent className="px-0 pb-0 sm:px-0 sm:pb-0">
              <div className="table-scroll">
                <table className="kb-table min-w-[780px]">
                  <caption className="sr-only">Audit logs, newest first</caption>
                  <thead>
                    <tr>
                      <th scope="col">Time (UTC)</th>
                      <th scope="col">Actor</th>
                      <th scope="col">Action</th>
                      <th scope="col">Entity</th>
                      <th scope="col">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td>
                          {log.actorEmail || log.actorName ? (
                            <>
                              <p className="text-sm font-semibold leading-tight">{log.actorName ?? 'Unknown user'}</p>
                              <p className="text-[11px] text-muted-foreground">{log.actorEmail ?? log.actorId}</p>
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              System{log.actorId ? ` · ${log.actorId}` : ''}
                            </span>
                          )}
                        </td>
                        <td>
                          <Badge variant="outline" className="font-mono text-[11px] normal-case">
                            {log.action}
                          </Badge>
                        </td>
                        <td className="text-xs">
                          {log.entityType ? (
                            <>
                              <span className="font-semibold">{log.entityType}</span>
                              {log.entityId ? (
                                <span className="block font-mono text-[11px] text-muted-foreground">
                                  {log.entityId}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td>
                          <MetadataDetails metadata={log.metadata} requestId={log.requestId} ip={log.ip} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              Page {data?.page ?? page} of {totalPages} · {data?.total ?? 0} log{' '}
              {(data?.total ?? 0) === 1 ? 'entry' : 'entries'}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || isFetching}
              >
                <ChevronLeft aria-hidden /> Newer
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page >= totalPages || isFetching}
              >
                Older <ChevronRight aria-hidden />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
