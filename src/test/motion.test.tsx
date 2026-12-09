import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { Button } from '@/components/ui/button';
import { MOTION, motionState } from '@/lib/motion';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('shared motion rules', () => {
  it('uses the requested 120ms press duration and .98 compression', () => {
    expect(MOTION.press).toBe(120);
    expect(motionState(false, 'press')).toEqual({ scale: 0.98 });
  });
  it('uses the requested hover and UI timings', () => {
    expect(MOTION.hover).toBe(180);
    expect(MOTION.ui).toBe(320);
  });
  it('reveals rise 16px with 70ms stagger and bounded 8% parallax', () => {
    expect(motionState(false)).toEqual({ opacity: 0, y: 16 });
    expect(MOTION.stagger).toBe(70);
    expect(MOTION.parallax).toBe(0.08);
    expect(MOTION.reveal).toBeGreaterThanOrEqual(500);
    expect(MOTION.reveal).toBeLessThanOrEqual(700);
  });
  it('uses one easing curve for entering and state changes', () => {
    expect(MOTION.enter).toEqual([0.2, 0.8, 0.2, 1]);
    expect(MOTION.state).toEqual(MOTION.enter);
  });
  it.each(['enter', 'press', 'hover'] as const)('reduced motion removes movement from %s', kind => {
    expect(motionState(true, kind)).toEqual({ opacity: 1 });
  });
  it('loading retains the action label and prevents duplicate clicks', () => {
    const { rerender } = render(<Button loading={false}>Reserve</Button>);
    expect(screen.getByRole('button')).toBeEnabled();
    rerender(<Button loading>Reserve</Button>);
    expect(screen.getByRole('button', { name: 'Reserve' })).toBeDisabled();
    expect(screen.getByRole('button')).toHaveAttribute('aria-busy', 'true');
    rerender(<Button loading={false} success>Reserve</Button>);
    expect(screen.getByRole('button')).toBeEnabled();
    expect(screen.getByRole('button')).toHaveAttribute('data-motion-state', 'success');
  });
  it('success never overrides an explicitly disabled action', () => {
    render(<Button success disabled>Save</Button>);
    expect(screen.getByRole('button')).toBeDisabled();
  });
});