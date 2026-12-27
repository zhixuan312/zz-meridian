import { Row } from '@/components/base/shell';
import { LoadingPage, NotYet } from '@/components/patterns/page-loading';
import { gatedLoading } from '@/data/refusal';
import { CustomerTrail } from '@/views/customer-trail';

/**
 * A customer on its way: the masthead as the page will have it (its trail and the room of its sentence), then its parts
 * as still cards at the heights a customer's have: its three figures, where it stands, and what it asks for beside its
 * latest requests. Its name is not known yet, so the heading says what the page is.
 */
export default function CustomerLoading() {
  return (
    <LoadingPage
      {...gatedLoading({ name: 'customer', title: 'Customer', kicker: <CustomerTrail />, back: { href: '/customers', label: 'Customers' } })}
      sentence
      sentenceRoom={{ h: 24, hp: 48 }}
    >
      <NotYet h={106} hp={194} />
      <NotYet h={183} hp={444} />
      <Row split="1/3">
        <NotYet h={310} hp={292} />
        <NotYet h={310} hp={449} />
      </Row>
    </LoadingPage>
  );
}
