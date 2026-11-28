/** Password strength for the hint under "New password" (mock heuristic, the server decides). */
export interface Strength {
  /** 0 (empty) to 4. */
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hint: string;
}

export const MIN_LENGTH = 10;

export function passwordStrength(pw: string): Strength {
  if (!pw)
    return {
      score: 0,
      label: '',
      hint: `Use at least ${MIN_LENGTH} characters. A few random words work well.`,
    };
  let score = 0;
  if (pw.length >= MIN_LENGTH) score++;
  if (pw.length >= 14) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length < MIN_LENGTH) score = Math.min(score, 1);
  const s = Math.max(1, score) as 1 | 2 | 3 | 4;
  const labels = ['', 'Weak', 'Fair', 'Good', 'Strong'];
  const hint =
    pw.length < MIN_LENGTH
      ? `${MIN_LENGTH - pw.length} more character${MIN_LENGTH - pw.length === 1 ? '' : 's'} to go.`
      : s < 3
        ? 'Longer is better: add a few more words.'
        : 'Looks good.';
  return { score: s, label: labels[s], hint };
}
