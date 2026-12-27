# Match stream

Connect to /ws?matchId=demo&since=N using WSS on the public origin. N is the last applied integer sequence. Use the public match ID. A client with an initial REST snapshot can start at its lastSeq. Sequence is per match across cycles. Store only the last contiguous cursor.

The server subscribes before reading the high-water mark, replays persisted rows in pages of 500, drains buffered events and signals {"type":"synced","lastSeq":N}. Ball envelopes have type ball, seq, matchId, cycleId, innings, over, ballInOver, eventType, totalRuns and score with runs, wickets and overs. The over and ball slot are one-based. sentAt is forwarding time, never database commit time.

Non-ball event names are chat, commentary.created, innings.summary, leaderboard.updated and match.completed. Chat carries messageId, displayName, text and timestamp. Commentary carries seq, text and source. Summaries carry innings, highlights and source. These events do not advance replay. Refresh the corresponding REST resources after a disconnect. Only deliveries have durable cursor replay.

Close codes include 1008 for invalid inputs or origin, 1013 for backpressure and 1011 for replay failure. Reconnect with exponential backoff. Ignore duplicates. If the next sequence exceeds cursor + 1, reconnect from the old cursor or request /api/matches/demo/balls?since=N. Inspect stored history independently of socket traffic.
