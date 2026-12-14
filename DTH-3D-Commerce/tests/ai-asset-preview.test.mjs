import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_ADMIN_AI_PREVIEW_BYTES } from '../shared/ai-asset-preview.mjs';
import { parseAdminPreview, readAdminPreviewBytes } from '../frontend/src/experience/admin/ai-assets/aiPreviewLoader.mjs';

const signal = () => new AbortController().signal;

test('Admin preview rejects an oversized HTTP length before buffering and cancels the body', async () => {
  let canceled = false;
  const body = new ReadableStream({ cancel() { canceled = true; } });
  const response = new Response(body, { headers: { 'Content-Length': String(MAX_ADMIN_AI_PREVIEW_BYTES + 1) } });
  await assert.rejects(readAdminPreviewBytes(response, signal()), { code: 'size' });
  assert.ok(canceled);
});

test('Admin preview bounds streamed bytes even without Content-Length', async () => {
  const chunk = new Uint8Array(1024 * 1024);
  let canceled = false;
  const response = new Response(new ReadableStream({
    pull(controller) { controller.enqueue(chunk); },
    cancel() { canceled = true; },
  }));
  await assert.rejects(readAdminPreviewBytes(response, signal()), { code: 'size' });
  assert.ok(canceled);
});

test('Admin preview detects a truncated transfer and gives a distinct session error', async () => {
  const truncated = new Response(Uint8Array.of(1, 2, 3), { headers: { 'Content-Length': '4' } });
  await assert.rejects(readAdminPreviewBytes(truncated, signal()), { code: 'transfer' });
  const denied = new Response('{}', { status: 403 });
  await assert.rejects(readAdminPreviewBytes(denied, signal()), /Sign in again/);
});

test('Admin preflight rejects invalid GLB bytes before creating a renderer', async () => {
  await assert.rejects(parseAdminPreview(new Uint8Array(0), signal()), { code: 'header' });
  await assert.rejects(parseAdminPreview(new Uint8Array(64), signal()), { code: 'header' });
});
