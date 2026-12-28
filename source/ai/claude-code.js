// Reads bills with Claude Code, using the Claude plan it is signed in to on this computer, so no API key is needed.
// Only the results command offers this. The app never does, because a plan is for its owner's own use.
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { PROVIDERS } from '../core/models.js';
import { AppError } from './errors.js';
import { asModel, modelName } from './providers.js';

const TIMEOUT = 5 * 60 * 1000;

/** Runs `claude` once with `input` and returns the final result it reports. */
function run(args, input) {
  return new Promise((done, fail) => {
    // No tools and no settings: it gets the photo and the prompt, and can’t open anything on this computer.
    const child = spawn('claude', args, { cwd: tmpdir(), timeout: TIMEOUT, stdio: ['pipe', 'pipe', 'ignore'] });
    let output = '';
    child.stdout.setEncoding('utf8').on('data', (part) => {
      output += part;
    });
    child.stdin.on('error', () => {}); // It stopped early. The close event below says so.
    child.on('error', () =>
      fail(new AppError('failed', 'Claude Code isn’t installed here. Install it, or use an API key in .env.'))
    );
    child.on('close', () => {
      const last = output.trim().split('\n').at(-1);
      try {
        done(JSON.parse(last));
      } catch {
        fail(new AppError('incomplete', 'Claude Code stopped before it answered. Try again.'));
      }
    });
    child.stdin.end(input);
  });
}

/** What a finished run gave us, or an error the person can act on. */
export function answerIn({ is_error: failed, result = '', structured_output: answer }) {
  if (failed && /limit/i.test(result))
    throw new AppError('busy', 'Your Claude plan has reached its limit. Try again after it resets.');
  if (failed && /log ?in|auth|credential/i.test(result))
    throw new AppError('bad_key', 'Claude Code isn’t signed in. Run "claude" once, sign in, then try again.');
  if (failed) throw new AppError('failed', 'Claude Code couldn’t take this request. Try again.');
  if (!answer) throw new AppError('incomplete', 'The AI didn’t finish its answer. Try again.');
  return JSON.stringify(answer);
}

export function createClaudeCode(wanted) {
  const { models } = PROVIDERS.find((p) => p.id === 'anthropic'),
    model = modelName(wanted, models);
  const send = async ({ system, text, images, schema, effort }) => {
    const photos = images.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.type, data: i.data } }));
    const message = { type: 'user', message: { role: 'user', content: [...photos, { type: 'text', text }] } };
    const args = ['--print', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json'];
    args.push('--model', model, '--effort', effort, '--system-prompt', system, '--json-schema', JSON.stringify(schema));
    args.push('--tools', '', '--strict-mcp-config', '--setting-sources', '', '--no-session-persistence');
    return answerIn(await run(args, `${JSON.stringify(message)}\n`));
  };
  return asModel({ provider: 'claude-code', label: 'Claude Code', model, models }, send);
}
