import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App, { APP_TITLE } from '../App';

describe('App', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    window.history.pushState({}, '', '/');
  });

  it('exports a component function and the expected title string', () => {
    expect(typeof App).toBe('function');
    expect(APP_TITLE).toBe('Splender');
  });

  it('renders the public room screen on the default route', () => {
    render(<App />);

    expect(screen.getByLabelText('내 이름')).toBeInTheDocument();
  });

  it('renders the private password prompt on the /poke route', () => {
    window.history.pushState({}, '', '/poke');

    render(<App />);

    expect(screen.getByLabelText('비밀번호')).toBeInTheDocument();
  });
});
