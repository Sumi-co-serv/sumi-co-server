import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portalReturnPath } from '../src/utilities/portalReturnPath.ts';

test('valid portal links keep their query and fragment', () => {
  for (const path of ['/portal', '/profile', '/students/courses/lessons/42?tab=1#lesson', '/courses/mentor']) assert.equal(portalReturnPath(path), path);
});
test('invalid or external destinations fall back to the portal', () => {
  for (const path of [null, undefined, {}, 'https://example.com', '//example.com', '/\\example.com', '/login', '/portal/../login', '/portal-other', '/ctf', '/portal\n']) assert.equal(portalReturnPath(path), '/portal');
});
