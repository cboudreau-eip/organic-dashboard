import {notFound} from 'next/navigation';
import {requireUser} from '../../lib/auth/server';
import {isOwner} from '../../lib/auth/access';
import OverviewPreview from '../../components/dashboard/OverviewPreview';
export const dynamic='force-dynamic';
export const metadata={title:'Overview design preview',robots:{index:false,follow:false}};
export default async function OverviewPreviewPage(){
 const {user}=await requireUser();
 if(!isOwner(user))notFound();
 return <OverviewPreview/>;
}
