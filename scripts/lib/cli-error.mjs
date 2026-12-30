// JSON-mode CLIs can report failures on stdout while stderr only names the target.
// Select error fields rather than logging stdout, which can contain query results.
export function describeCliError(error) {
  const details = [];
  const stdout = String(error?.stdout ?? '').trim();
  const candidates = [stdout, ...stdout.split(/\r?\n/)];
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      const failure = parsed?.error;
      if (!failure) continue;
      if (typeof failure === 'string') details.push(failure);
      else for (const key of ['code', 'message', 'hint']) {
        if (typeof failure[key] === 'string') details.push(failure[key]);
      }
      break;
    } catch { /* Not a JSON error envelope. */ }
  }
  if (error?.stderr) details.push(String(error.stderr).trim());
  if (error?.code !== undefined) details.push(`Exit code: ${error.code}`);
  if (error?.killed) details.push('CLI process timed out or was terminated.');
  if (!details.length) details.push(error instanceof Error ? error.message : String(error));
  let message = details.join('\n');
  for (const [name, value] of Object.entries(process.env)) {
    if (/TOKEN|SECRET|PASSWORD|KEY/i.test(name) && value && value.length >= 8) {
      message = message.split(value).join('[REDACTED]');
    }
  }
  return message.replace(/\bsbp_[A-Za-z0-9_-]+\b/g, '[REDACTED]').slice(0, 2400);
}
