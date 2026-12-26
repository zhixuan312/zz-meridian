import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';

/** Settings on its way: its four sections, each a still card at the height the section has. */
export default function SettingsLoading() {
  return (
    <LoadingPage {...gatedLoading({ name: 'settings', title: 'Settings' })} width="form">
      <NotYet h={203} hp={306} />
      <NotYet h={286} hp={462} />
      <NotYet h={116} hp={149} />
      <NotYet h={120} hp={224} />
    </LoadingPage>
  );
}
