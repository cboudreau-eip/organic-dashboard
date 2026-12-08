import {notFound} from 'next/navigation';
import {requireUser} from '../../lib/auth/server';
import {isOwner} from '../../lib/auth/access';
import OverviewThird from '../../components/dashboard/OverviewThird';
export const dynamic='force-dynamic';
export const metadata={title:'Overview · Design 3',robots:{index:false,follow:false}};
export default async function Page(){const {user}=await requireUser();if(!isOwner(user))notFound();return <OverviewThird/>;}
