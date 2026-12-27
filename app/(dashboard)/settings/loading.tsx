import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';

/**
 * Settings on its way: the sections everyone has, each a still card at the height the section has. Whether there is an
 * assistant to show or hide is known at the request, not here, so that section keeps no room.
 */
export default function SettingsLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'settings', title: 'Settings' })} width="form">
      <NotYet h={203} hp={307} />
      <NotYet h={286} hp={462} />
      <NotYet h={120} hp={224} />
    </LoadingPage>
  );
}
