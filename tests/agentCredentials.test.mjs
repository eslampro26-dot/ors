import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_ACTIVE,
  AGENT_SUSPENDED,
  isAgentActive,
  isAgentSuspended,
  nextAgentStatus,
  passwordForUpdate,
  lockoutMessage,
} from '../src/lib/agentAuth.js';
import { generateAgentPassword } from '../src/lib/agentPassword.js';

test('an active agent is recognised in both spellings', () => {
  // The admin toggle used to write 'Active', which the login route rejected.
  assert.equal(isAgentActive(AGENT_ACTIVE), true);
  assert.equal(isAgentActive('Active'), true);
  assert.equal(isAgentActive('active'), true);
  assert.equal(isAgentActive(' ACTIVE '), true);
  assert.equal(isAgentActive(AGENT_SUSPENDED), false);
  assert.equal(isAgentActive('Suspended'), false);
  assert.equal(isAgentActive(''), false);
  assert.equal(isAgentActive(undefined), false);
});

test('suspension is recognised in both spellings', () => {
  assert.equal(isAgentSuspended(AGENT_SUSPENDED), true);
  assert.equal(isAgentSuspended('Suspended'), true);
  assert.equal(isAgentSuspended(AGENT_ACTIVE), false);
  assert.equal(isAgentSuspended(undefined), false);
});

test('the toggle only ever writes the canonical Arabic values', () => {
  assert.equal(nextAgentStatus(AGENT_ACTIVE), AGENT_SUSPENDED);
  assert.equal(nextAgentStatus('Active'), AGENT_SUSPENDED);
  assert.equal(nextAgentStatus(AGENT_SUSPENDED), AGENT_ACTIVE);
  assert.equal(nextAgentStatus('Suspended'), AGENT_ACTIVE);
  assert.equal(nextAgentStatus(undefined), AGENT_ACTIVE);
});

test('an empty password box means keep the stored password', () => {
  assert.equal(passwordForUpdate(''), null);
  assert.equal(passwordForUpdate('   '), null);
  assert.equal(passwordForUpdate(undefined), null);
  assert.equal(passwordForUpdate(null), null);
  assert.equal(passwordForUpdate('QaTest12345'), 'QaTest12345');
  assert.equal(passwordForUpdate('  spaced  '), '  spaced  ');
});

test('the lockout message reads in minutes, never raw seconds', () => {
  assert.match(lockoutMessage(900), /15 دقيقة/);
  assert.match(lockoutMessage(60), /1 دقيقة/);
  assert.match(lockoutMessage(30), /1 دقيقة/);
  assert.match(lockoutMessage(120), /2 دقيقتين/);
  assert.match(lockoutMessage(300), /5 دقائق/);
  assert.doesNotMatch(lockoutMessage(900), /ثانية/);
});

test('generated passwords are long, unambiguous and not repeated', () => {
  const first = generateAgentPassword();
  const second = generateAgentPassword();
  assert.equal(first.length, 12);
  assert.notEqual(first, second);
  assert.doesNotMatch(first, /[0O1lI]/);
});
