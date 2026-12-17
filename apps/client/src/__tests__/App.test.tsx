import { describe, expect, it } from 'vitest';
import App, { APP_TITLE } from '../App';

describe('App', () => {
  it('exports a component function and the expected title string', () => {
    expect(typeof App).toBe('function');
    expect(APP_TITLE).toBe('Splender');
  });
});
