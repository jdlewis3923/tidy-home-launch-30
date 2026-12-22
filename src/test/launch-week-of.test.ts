import {describe,it,expect} from 'vitest';
import {startsLine} from '@/lib/launch';
const cfg:any={cleaning:{first_visit_date:'2026-12-07'},lawn:{first_visit_date:'2026-12-07'},car:{first_visit_date:null},global:{start_date_public:true}};
describe('founding start wording',()=>{
 it('names no week or date, even when asked for week-of wording',()=>expect(startsLine(cfg,'en',['cleaning'],'long',true)).toBe('Now booking. Tidy Customer Care confirms your first visit day'));
 it('Spanish names no week or date',()=>expect(startsLine(cfg,'es',['lawn'],'long',true)).toBe('Ya estamos reservando. Tidy Customer Care confirma el día de tu primera visita'));
});
