import { it } from 'test-anywhere';
import { verify } from '../../experiments/issue-16-formal-readings.mjs';

it('recounts competing formal readings in every pinned contract solution', () => {
  verify();
});
