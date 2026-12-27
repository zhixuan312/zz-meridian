'use client';

import { ACTIVITY, DEMO_NOW } from '@/system/fixtures/sample';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { Specimen, State } from '@/system/specimen';
import { LinesSkeleton } from '@/components/patterns/page-loading';
import { ActivityFeed } from '.';
import { app } from '@/app.config';

export default function ActivityFeedPreview() {
  return (
    <>
      <Specimen label="In a card" note="A person, the system, or an agent acting for a person. An agent's line names the agent and who it acted for.">
        <Card className="w-full">
          <CardHeader title="Activity" description="Changes to this workspace, newest first" divided />
          <CardBody><ActivityFeed events={ACTIVITY} now={DEMO_NOW} /></CardBody>
        </Card>
      </Specimen>
      <Specimen label="Actors" note="A person, the system with its tone, and an agent with the person it acted for; newest first, as in every feed. An event about a record links its object to it, with the arrow: the deploy opens Releases." stack>
        <ActivityFeed
          now={DEMO_NOW}
          events={[
            { id: 'p', at: new Date(DEMO_NOW.getTime() - 9 * 60_000).toISOString(), actor: 'Maya Chen', verb: 'rotated', object: 'the production signing key' },
            { id: 'w', at: new Date(DEMO_NOW.getTime() - 36 * 60_000).toISOString(), actor: app.name, system: true, verb: 'shifted traffic', object: 'from eu-west-1 to eu-central-1', tone: 'warning' },
            { id: 'a', at: new Date(DEMO_NOW.getTime() - 2.4 * 3600_000).toISOString(), actor: 'Jonas Weber', via: 'Claude', verb: 'raised the rate limit for', object: 'Parallax AI to 2,000 rpm' },
            { id: 's', at: new Date(DEMO_NOW.getTime() - 5.1 * 3600_000).toISOString(), actor: app.name, system: true, verb: 'deployed', object: 'gateway v4.18.2', href: '/releases', tone: 'positive' },
            { id: 'u', at: new Date(DEMO_NOW.getTime() - 26 * 3600_000).toISOString(), actor: 'Someone not recorded', unknown: true, verb: 'issued a token for', object: 'the staging gateway' },
          ]}
        />
      </Specimen>
      <Specimen label="Empty and loading" note="The feed draws only events: with none, its card says so in its own words in place of the list; a card that waits for its events on its own draws lines in their place, and a page that waits whole draws a still card.">
        <State label="Empty" className="w-full max-w-md">
          <Card className="w-full">
            <CardHeader title="Activity" description="Changes to this workspace, newest first" divided />
            <CardBody><p className="py-2 text-sm text-ink-2">No activity yet. Changes to keys, limits and deployments appear here.</p></CardBody>
          </Card>
        </State>
        <State label="Loading" className="w-full max-w-md"><LinesSkeleton lines={3} /></State>
      </Specimen>
    </>
  );
}
