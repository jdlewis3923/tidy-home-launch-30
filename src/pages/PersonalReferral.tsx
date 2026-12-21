import { REFERRAL_CODE_PATTERN } from "@/lib/referralShare";
import { useParams } from 'react-router-dom';
import Refer from './Refer';
import NotFound from './NotFound';
export default function PersonalReferral() {
 const {code} = useParams();
 return code && REFERRAL_CODE_PATTERN.test(code) ? <Refer/> : <NotFound/>;
}
