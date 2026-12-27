# WebSocket evidence — 27 December 2026

> Historical evidence recorded in `dd98808`. The exact pre-commit working tree was not independently fingerprinted. See [current checks](../TESTING.md).

The previous public hostname failed DNS resolution. No public latency certification is available. All results below are local. No previous assessment run is counted.

The disposable environment used Nginx with two API upstreams, PostgreSQL, Redis, a simulator and BullMQ. API processes and the load generator shared Docker resources on one computer. Separate replicas were also running during some tests. The load generator used the host-published gateway. These runs are not independent regional clients.

## Results

Each row had all clients connected and synchronised. Missing, globally missed, duplicate and sequence violations were zero in every row. Counts are fan-out messages. Replay is an additional connection from the lower cursor. All times are milliseconds.

|Run|Clients|Actual / expected|Replay|Mean|p95|p99|Max|Longest interval|Result|
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
|Existing installation|50|400 / 400|8|98.6|170|173|173|2503|Pass|
|Isolated initial|50|300 / 300|6|109.3|126|147|148|2502|Pass|
|Isolated initial|100|600 / 600|6|102.5|117|119|119|2501|Pass|
|Isolated initial|250|1500 / 1500|6|184.3|265|274|276|2502|Pass|
|Isolated initial|500|3000 / 3000|6|433.3|1620|1665|1675|2503|Fail|
|Concurrent verification, 60 s|50|1200 / 1200|24|435.5|911|1129|1130|2578|Fail|
|Concurrent verification|500|2500 / 2500|5|1698.0|3873|3940|3961|5992|Fail|
|Rebuilt API pair, 75 s|50|1500 / 1500|30|114.6|246|296|311|2503|Pass|
|Rebuilt API pair|500|3000 / 3000|6|153.9|233|289|360|2508|Pass|
|After initial Redis recovery|50|250 / 250|5|107.1|164|165|166|2502|Pass|

## Interpretation

The 75-second test covered sequences 378–407. The harness reads lower and upper sequence watermarks after client sync and obtains the interval independently from the stored replay API. It waits for the deadline, compares each socket and reconnects one client. It exits nonzero on an empty interval, missing records or timestamps, negative latency, failed synchronisation, gaps, duplicates, ordering errors, maximum latency at least 1,000 ms or a measured interval over three seconds.

Latency starts at the persisted delivery timestamp, which precedes transaction commit. It includes database work and is not an exact commit timestamp. Simulator cadence excludes initial and final partial intervals. The largest tested run is short, not a multi-hour soak. Concurrent load showed meaningful tail risk.

At one mixed build/load sample the application container used 332.06% CPU and 940.2 MiB, PostgreSQL 1.27% and 174 MiB, Redis 0.62% and 5.035 MiB. After the final 500-client test the combined application container used 0.19% CPU and 807.3 MiB, PostgreSQL 0.01% and 299.7 MiB, Redis 0.44% and 6.926 MiB, Nginx 0% and 12.29 MiB. These samples are not peaks. Outbox backlog was zero at the end. A queue sample recorded zero waiting and failed commentary jobs. A separate snapshot found 416 demo balls and 416 stored fallback lines, zero AI lines.

## Reproduction

Run `BASE_URL=http://localhost:4000 node tests/load/ws-distributed.cjs 50 75000` with the locked dependencies installed. Use a client with a synchronised clock and reserve an independent host. Collect container statistics throughout the run. Keep failed runs. Verify the public URL, WSS, reconnect and a sustained soak before sign-off.

## Fault checks

The actual public harness invocation failed before connecting with DNS ENOTFOUND and exit status 1. After an isolated API restart, a client replayed 536 through 539 from cursor 535. During the initial Redis pause the longest observed interval was 5,713 ms. After the simulator publish timeout change a second pause preserved sequences 477 through 484 at intervals of 2,493–2,507 ms. Readiness went from not_ready to ready and zero unpublished rows remained. No socket latency guarantee is made during outages.
