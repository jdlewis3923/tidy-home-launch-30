import { describe, expect, it } from 'vitest';
import { homeProfileCanAddPhotos, estateFirstVisitCost, homeProfileFields } from '@/lib/home-profile';
describe('home policy limits', () => {
  it('lawn-only profiles contain exactly gate/access, pets, sprinklers and areas to avoid', () => expect(homeProfileFields(['lawn']).map(f => f[0])).toEqual(['gateAccess', 'pets', 'sprinklers', 'lawnAvoid']));
  it('car-only profiles contain parking and water/power', () => expect(homeProfileFields(['detailing']).map(f => f[0])).toEqual(['parking', 'utilities']));
  it('cleaning retains existing fields', () => expect(homeProfileFields(['cleaning']).map(f => f[0])).toEqual(['offLimits', 'presentation', 'surfaces', 'products', 'notes']));
  it('bundles include each subscribed service once', () => expect(homeProfileFields(['lawn','cleaning','detailing','car_wash']).map(f => f[0])).toEqual(['offLimits','presentation','surfaces','products','notes','gateAccess','pets','sprinklers','lawnAvoid','parking','utilities']));
  it('allows six photos, refuses a seventh', () => { expect(homeProfileCanAddPhotos(5,1)).toBe(true); expect(homeProfileCanAddPhotos(6,1)).toBe(false); });
  it('records Estate first-visit cost as $85', () => { expect(estateFirstVisitCost(4)).toBe(85); });
  it('records Estate Plus first-visit cost as $119', () => { expect(estateFirstVisitCost(5)).toBe(119); });
});