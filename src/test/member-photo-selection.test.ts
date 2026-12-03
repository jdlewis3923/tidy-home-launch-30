import { describe, expect, it } from 'vitest';
import { resultPhoto, upcomingPhoto } from '@/lib/member-photo-selection';

describe('Member photos follow actual services', () => {
 it.each([['lawn','lawn'],['cleaning','cleaning'],['detailing','car']])('matches %s completion and a distinct dashboard shot', (service, topic) => {
  expect(resultPhoto([service], 'complete')).toBe(`complete-${topic}`);
  expect(resultPhoto([service], 'hero')).toBe(`hero-${topic}`);
 });
 it('uses bundle results only for distinct selected services', () => {
  expect(resultPhoto(['cleaning','lawn'], 'complete')).toBe('complete-bundle');
  expect(resultPhoto(['detailing','car_wash'], 'hero')).toBe('hero-car');
 });
 it.each(['lawn','cleaning','detailing'])('matches the next %s visit equipment', service => {
  expect(upcomingPhoto({service})).toBe(`arrival-${service==='detailing'?'car':service}`);
 });
 it('uses car equipment for a separate car-wash visit', () => {
  expect(upcomingPhoto({service:'cleaning',visit_kind:'car_wash'})).toBe('arrival-car');
 });
 it('uses a planner when there is no next visit or selected service', () => {
  expect(upcomingPhoto(null)).toBe('planner');
  expect(resultPhoto([], 'hero')).toBe('planner');
 });
});