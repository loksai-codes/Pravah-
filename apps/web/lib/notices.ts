export const notices = {
  'scan-quota': 'You have used all three scans for today. Try again after midnight UTC.',
  'request-quota': 'Too many requests. Wait a minute and try again.',
  'stale-base': 'The repository branch changed since the scan. Run a fresh scan from Repositories before requesting a fix.',
  'unsupported-pattern': 'Pravah cannot safely patch this code pattern. Open the finding evidence and review the change manually.',
  'recovery-pending': 'A previous fix may still be publishing. Wait for its publication window to end, then choose Recover fix again.',
  'recovery-conflict': 'The fix branch or scanned base changed during recovery. Review any existing pull request, then run a fresh scan.',
  'recovery-failed': 'GitHub access or publication could not be confirmed. Refresh GitHub access, then try Recover fix again.',
} as const;

export function noticeText(value: unknown) {
  return typeof value === 'string' && Object.hasOwn(notices, value) ? notices[value as keyof typeof notices] : undefined;
}
