'use client';

import type { UIMessage } from 'ai';
import { Specimen, State } from '@/system/specimen';
import { AssistantLauncher } from './launcher';
import { AssistantPanel } from '.';

const say = (id: string, role: 'user' | 'assistant', text: string): UIMessage => ({ id, role, parts: [{ type: 'text', text }] });

const asked = (id: string, text: string, title: string): UIMessage => ({ ...say(id, 'user', text), metadata: { page: { path: '/', title } } });

/** A reply in the shape a real model sends: markdown, not a plain sentence. */
const thread = [
  asked('1', 'Why did p95 latency rise on Tuesday?', 'Home'),
  say('2', 'assistant', 'Latency rose from **212ms to 340ms** between 08:00 and 09:30 UTC:\n\n- Parallax AI ran its batch job\n- error rate stayed at `0.2%`'),
];

const noop = () => {};

const change = { title: 'Change 2 members', tone: 'neutral', changes: [{ label: 'Alice Moreno', from: 'Active', to: 'Suspended' }, { label: 'Ravi Patel', from: 'Active', to: 'Suspended' }], outcomeVersion: 1 };
const removal = { title: 'Remove Alice Moreno', tone: 'critical', changes: [{ label: 'Alice Moreno', from: 'Members', to: 'Removed' }], outcomeVersion: 1 };

/** A turn proposing a change, with its tool part in the given state. */
const proposing = (name: string, preview: object, tool: Record<string, unknown>): UIMessage[] => [
  asked('u', 'Make that change.', 'Members'),
  { id: 'a', role: 'assistant', parts: [{ type: 'text', text: 'Here is the change. Nothing happens until you approve it.' }, { type: 'data-proposal', id: 'c', data: preview }, { type: `tool-${name}`, toolCallId: 'c', input: {}, ...tool }] } as UIMessage,
];

export default function AssistantPreview() {
  return (
    <>
      <Specimen label="Launcher" note="Under a pointer it stands at the page's top right, level with the page's name; under a finger it is first in the top bar's tools. Closed: the panel is not in the page and takes no width.">
        <State label="Under a pointer, closed"><AssistantLauncher words open={false} onClick={noop} /></State>
        <State label="Under a pointer, open"><AssistantLauncher words open onClick={noop} /></State>
        <State label="Under a finger, closed"><AssistantLauncher open={false} onClick={noop} /></State>
        <State label="Under a finger, open"><AssistantLauncher open onClick={noop} /></State>
      </Specimen>
      <Specimen label="Panel" note="From 1024px a third column at the assistant width; below it the same panel is a sheet over the page, the whole width of a phone. Empty, it offers the questions the page in view shares (SharedContext.questions), and only its line where the page shares none." className="items-start">
        <State label="Empty"><AssistantPanel inline messages={[]} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Empty, with the page's questions"><AssistantPanel inline messages={[]} questions={['Why did requests change over the last 30 days?', 'What moved revenue over the last 30 days?', 'Is anything on this page out of the ordinary?']} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="A short thread"><AssistantPanel inline messages={thread} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Across pages"><AssistantPanel inline messages={[...thread, asked('3', 'Which keys are unused?', 'API keys'), say('4', 'assistant', 'Two keys have not been used in 30 days.')]} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Error"><AssistantPanel inline messages={thread.slice(0, 1)} error="The assistant could not reach its provider. Try again." onRetry={noop} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Signed in as someone else"><AssistantPanel inline messages={[]} error="You are signed in as someone else now, so the earlier conversation was cleared. Ask again." onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Waiting for the answer"><AssistantPanel inline busy messages={thread.slice(0, 1)} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
      </Specimen>
      <Specimen label="Changes" note="Every mutation arrives as a Proposal from the server's preview; only a waiting one shows buttons. A removal is critical. Applying, applied, failed and dismissed show their state and no buttons; a change closed without an answer expires, with its reason." className="items-start">
        <State label="Waiting"><AssistantPanel inline messages={proposing('update_members', change, { state: 'approval-requested', approval: { id: 'x' } })} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Waiting, a removal"><AssistantPanel inline messages={proposing('remove_members', removal, { state: 'approval-requested', approval: { id: 'x' } })} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Applying"><AssistantPanel inline messages={proposing('update_members', change, { state: 'approval-responded', approval: { id: 'x', approved: true } })} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Applied"><AssistantPanel inline messages={proposing('update_members', change, { state: 'output-available', output: { status: 'applied', result: [] }, approval: { id: 'x', approved: true } })} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Applied, cached reads stale"><AssistantPanel inline messages={proposing('update_members', change, { state: 'output-available', output: { status: 'applied', result: [], warning: 'The change applied, but cached reads could not be refreshed. The page may still show earlier data. Do not apply this change again.' }, approval: { id: 'x', approved: true } })} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Failed"><AssistantPanel inline messages={proposing('update_members', change, { state: 'output-error', errorText: 'Ravi Patel was removed before the change applied, so nothing was changed.', approval: { id: 'x', approved: true } })} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Dismissed"><AssistantPanel inline messages={proposing('remove_members', removal, { state: 'output-denied', approval: { id: 'x', approved: false } })} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
        <State label="Expired"><AssistantPanel inline messages={proposing('remove_members', removal, { state: 'output-denied', approval: { id: 'x', approved: false, reason: 'The page was reloaded before anyone approved it.' } })} onSend={noop} onClose={noop} onDecide={noop} onClear={noop} className="h-120 rounded-lg border" /></State>
      </Specimen>
    </>
  );
}
