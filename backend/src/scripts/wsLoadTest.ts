import WebSocket from 'ws';

const WS_URL = process.env.WS_LOAD_URL || 'ws://localhost:4000/ws?matchId=demo&since=0';
const API_URL = process.env.API_LOAD_URL || 'http://localhost:4000';
const CLIENT_COUNT = Number(process.env.WS_CLIENTS || 50);
const WAIT_MS = Number(process.env.WS_WAIT_MS || 9000);

interface ClientResult {
  id: number;
  connected: boolean;
  seqs: number[];
  duplicates: number;
  outOfOrder: number;
  gaps: number;
  latenciesMs: number[];
  errors: string[];
}

async function run() {
  console.log(`Starting WebSocket load test: ${CLIENT_COUNT} concurrent clients -> ${WS_URL}`);
  console.log(`Listening window: ${WAIT_MS}ms`);

  // Check current latest sequence before connecting
  const preRes = await fetch(`${API_URL}/api/matches/demo`);
  if (!preRes.ok) {
    throw new Error(`Failed to fetch demo match before test: HTTP ${preRes.status}`);
  }
  const preData = (await preRes.json()) as { lastSeq: number };
  const startLastSeq = preData.lastSeq;
  console.log(`Initial demo match lastSeq: ${startLastSeq}`);

  const results: ClientResult[] = [];
  const sockets: WebSocket[] = [];

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      const result: ClientResult = {
        id: idx + 1,
        connected: false,
        seqs: [],
        duplicates: 0,
        outOfOrder: 0,
        gaps: 0,
        latenciesMs: [],
        errors: [],
      };
      results.push(result);

      return new Promise<void>((resolve) => {
        const ws = new WebSocket(WS_URL);
        sockets.push(ws);
        const seen = new Set<number>();
        let lastSeq = 0;

        const timer = setTimeout(() => resolve(), 5000);

        ws.on('open', () => {
          result.connected = true;
          clearTimeout(timer);
          resolve();
        });

        ws.on('message', (raw) => {
          try {
            const msg = JSON.parse(String(raw)) as {
              type: string;
              seq?: number;
              sentAt?: string;
            };
            if (msg.type === 'ball' && typeof msg.seq === 'number') {
              const recvAt = Date.now();
              if (seen.has(msg.seq)) {
                result.duplicates += 1;
              } else {
                seen.add(msg.seq);
              }
              if (lastSeq > 0 && msg.seq <= lastSeq) {
                result.outOfOrder += 1;
              }
              if (lastSeq > 0 && msg.seq > lastSeq + 1) {
                result.gaps += msg.seq - lastSeq - 1;
              }
              lastSeq = Math.max(lastSeq, msg.seq);
              result.seqs.push(msg.seq);

              // Measure live delivery latency only (ignore replayed historical events)
              if (msg.seq > startLastSeq && msg.sentAt) {
                const sentMs = Date.parse(msg.sentAt);
                if (!Number.isNaN(sentMs)) {
                  result.latenciesMs.push(Math.max(0, recvAt - sentMs));
                }
              }
            }
          } catch (err) {
            result.errors.push(String(err));
          }
        });

        ws.on('error', (err) => {
          result.errors.push(err.message);
          clearTimeout(timer);
          resolve();
        });
      });
    })
  );

  await new Promise((resolve) => setTimeout(resolve, WAIT_MS));

  for (const ws of sockets) {
    try {
      ws.close();
    } catch {
      // Ignore
    }
  }

  const connectedCount = results.filter((r) => r.connected).length;
  const totalDuplicates = results.reduce((sum, r) => sum + r.duplicates, 0);
  const totalOutOfOrder = results.reduce((sum, r) => sum + r.outOfOrder, 0);
  const totalGaps = results.reduce((sum, r) => sum + r.gaps, 0);
  const allLatencies = results.flatMap((r) => r.latenciesMs).sort((a, b) => a - b);
  const maxLatency = allLatencies.length > 0 ? allLatencies[allLatencies.length - 1] : 0;
  const avgLatency =
    allLatencies.length > 0
      ? Math.round(allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length)
      : 0;
  const p95Latency =
    allLatencies.length > 0 ? allLatencies[Math.floor(allLatencies.length * 0.95)] : 0;

  const maxSeqPerClient = results.map((r) => (r.seqs.length ? r.seqs[r.seqs.length - 1] : 0));
  const minFinalSeq = Math.min(...maxSeqPerClient);
  const maxFinalSeq = Math.max(...maxSeqPerClient);
  const liveBallsObserved = Math.max(0, minFinalSeq - startLastSeq);

  console.log('\n=== WebSocket Load Test Report ===');
  console.log(`Connected clients:   ${connectedCount}/${CLIENT_COUNT}`);
  console.log(`Live balls received: ${liveBallsObserved} (min final seq=${minFinalSeq}, max final seq=${maxFinalSeq})`);
  console.log(`Duplicates:          ${totalDuplicates}`);
  console.log(`Out-of-order events: ${totalOutOfOrder}`);
  console.log(`Missing seq gaps:    ${totalGaps}`);
  console.log(`Latency avg / p95 / max: ${avgLatency}ms / ${p95Latency}ms / ${maxLatency}ms`);

  const passed =
    connectedCount === CLIENT_COUNT &&
    totalDuplicates === 0 &&
    totalOutOfOrder === 0 &&
    totalGaps === 0 &&
    liveBallsObserved >= 1 &&
    maxLatency < 1000;

  if (!passed) {
    console.error('LOAD TEST FAILED');
    process.exit(1);
  }

  console.log('LOAD TEST PASSED');
}

run().catch((err) => {
  console.error('Load test crashed:', err);
  process.exit(1);
});
