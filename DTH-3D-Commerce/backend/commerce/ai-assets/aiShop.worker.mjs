import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { prepareWebGLB250b } from '../../../tools/prepare-web-glb250b.mjs';

const { source, staging, jobId, allowSimplification } = workerData;
try {
  const manifest = await prepareWebGLB250b(source, staging, jobId, { allowSimplification });
  const candidate = manifest.candidates.find(result => result.preflight.status === 'pass');
  if (!candidate) parentPort.postMessage({ failure: 'budget', code: manifest.candidates.at(-1)?.preflight.code });
  else parentPort.postMessage({
    candidateFile: path.basename(candidate.path),
    sourceBytes: manifest.sourceBytes, sourceSha256: manifest.sourceSha256,
    bytes: candidate.bytes, sha256: candidate.sha256, vertices: candidate.vertices, triangles: candidate.triangles,
  });
} catch {
  parentPort.postMessage({ failure: 'input' });
}
