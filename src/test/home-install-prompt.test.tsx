import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HomeInstallPrompt from '@/components/dashboard/HomeInstallPrompt';

const key = 'tidy_home_install_prompt_dismissed_v2';
let mobile = true;
beforeEach(() => {
  vi.useFakeTimers(); localStorage.clear(); mobile = true;
  vi.stubGlobal('matchMedia', (query: string) => ({matches: query.includes('767px') ? mobile : false, addEventListener: vi.fn(), removeEventListener: vi.fn()}));
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function open() { render(<HomeInstallPrompt/>); act(() => { vi.advanceTimersByTime(1500); }); }
describe('home installation choice', () => {
  it.each(['Dismiss','Not now'])('%s closes and remains dismissed on the next visit', name => {
    open(); fireEvent.click(screen.getByRole('button', {name}));
    expect(localStorage.getItem(key)).toBe('1'); expect(screen.queryByRole('button', {name:'Dismiss'})).toBeNull();
    cleanup(); open(); expect(screen.queryByRole('button', {name:'Dismiss'})).toBeNull();
  });
  it('never opens on desktop', () => { mobile=false; open(); expect(screen.queryByRole('button', {name:'Dismiss'})).toBeNull(); });
  it('still closes if saving the choice is unavailable', () => {
    open(); vi.spyOn(Storage.prototype,'setItem').mockImplementation(() => { throw new Error('Storage blocked'); });
    fireEvent.click(screen.getByRole('button', {name:'Dismiss'})); expect(screen.queryByRole('button', {name:'Dismiss'})).toBeNull();
  });
});