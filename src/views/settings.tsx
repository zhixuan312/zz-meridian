'use client';


import { Suspense, createContext, use, useCallback, useContext, useEffect, useId, useState } from 'react';
import { useShareView } from '@/components/base/use-share-view';
import type { SharedContext } from '@/lib/shared-context';
import { Lock, Moon, Monitor, Sun } from 'lucide-react';
import { app, domain, workspaceSlug } from '@/app.config';
import { ACCENTS } from '@/lib/preferences';
import { usePreferences } from '@/components/base/providers';
import { useAssistantAvailable } from '@/components/base/shell';
import { FormSection, SettingRow } from '@/components/patterns/form-section';
import { Input } from '@/components/ui/input';
import { AccentSwatches } from '@/components/ui/radio-group';
import { Segmented } from '@/components/ui/segmented';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import type { ActionResult } from '@/lib/collection';
import { offlineWrite } from '@/lib/kept';

/** Settings, in sections that save on their own. Each section reports where it stands now, in a line, so the page's shared context holds what inputs and switches show (decision 0011). */
const Report = createContext<(section: string, line: string) => void>(() => {});
function useReport(section: string, line: string) {
  const report = useContext(Report);
  useEffect(() => report(section, line), [report, section, line]);
}

const SECTIONS = ['Workspace', 'Appearance', 'Assistant', 'Agents and MCP'];

/** Settings as both agents read it: every section's current values, which an input's or a switch's text does not carry. */
export function settingsContext(lines: Record<string, string>): SharedContext {
  return {
    view: 'settings',
    title: 'Settings',
    address: '/settings',
    scope: 'this workspace\'s settings, and this device\'s appearance',
    facts: SECTIONS.filter((k) => lines[k]).map((k) => ({ label: k, value: lines[k] })),
    insights: [],
    unknowns: ['A setting an agent wants changed is the person\'s to change here: none of these is offered to an agent as a change.'],
  };
}

/** What this person may do with the workspace, computed on the server with `may` and passed in: the view is a client module, so it never asks the policy itself. */
export type SettingsMay = {
  workspaceRead: boolean;
  workspaceUpdate: boolean;
};

/** The workspace as the page read it through the collection: the name the section edits, and the address it shows. */
export type WorkspaceValues = { name: string; slug: string };

/** The server action the section saves through: the shared `Result`, and never a thrown error at the person. */
export type SaveWorkspace = (input: { name: string }) => Promise<ActionResult>;

/**
 * What the form shows when the page hands it no record: the identity the sample has always shown. The page reads the
 * `workspace` collection and passes it; this is the fallback for a policy that does not bind the collection, and for the
 * checks that render this view on its own.
 */
const WORKSPACE_DEFAULTS: WorkspaceValues = { name: `${app.name} ${app.workspace}`, slug: workspaceSlug };

/**
 * Settings, split by need: Appearance, Assistant and Agents and MCP are for everyone; the Workspace follows `may`. A
 * person who may not change the workspace sees its fields read-only, marked so and naming nobody who could change them,
 * and never a control that would refuse: no save bar. `unreadable` is the page's word that the workspace's own read
 * threw: the section then says so and offers no form at all.
 */
export function SettingsBody({ may, workspace, save, unreadable }: { may: SettingsMay; workspace?: WorkspaceValues | null; save?: SaveWorkspace; unreadable?: boolean }) {
  const [lines, setLines] = useState<Record<string, string>>({});
  const report = useCallback((section: string, line: string) => setLines((l) => (l[section] === line ? l : { ...l, [section]: line })), []);
  useShareView(settingsContext(lines));
  return (
    <Report value={report}>
    <div className="flex flex-col gap-(--stack-gap)">
      {may.workspaceRead ? (unreadable ? (
        // A read that failed is not an empty workspace: drawing the template's name in an editable field let an Owner
        // press Save and write it over the one the read could not reach. The section says so and offers no form.
        <FormSection title="Workspace" tone="critical" description="The workspace could not be read, so nothing here can be changed." readOnly as="div">
          <p className="text-sm text-ink-2">Reload the page to try again.</p>
        </FormSection>
      ) : (
        <Workspace may={may} record={workspace ?? WORKSPACE_DEFAULTS} save={save} />
      )) : null}
      <Appearance />
      <Assistant />
      <Agents />
    </div>
    </Report>
  );
}

function Workspace({ may, record, save }: { may: SettingsMay; record: WorkspaceValues; save?: SaveWorkspace }) {
  const [v, setV] = useState(record);
  const [base, setBase] = useState(record);
  const [from, setFrom] = useState(record);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const nameId = useId();
  const nameErrorId = useId();
  // Only a person who may change the workspace, with somewhere to save it, has anything to save or discard; everyone
  // else reads the values as they are.
  const editable = may.workspaceUpdate && save !== undefined;
  const dirty = editable && JSON.stringify(v) !== JSON.stringify(base);
  // A newer record (another tab saved, the page was refreshed) is what is saved now: it shows at once, and an edit in
  // progress stays over it, Discard then putting the newer values back.
  if (JSON.stringify(record) !== JSON.stringify(from)) {
    setFrom(record);
    setBase(record);
    if (!dirty) setV(record);
  }
  const nameError = v.name.trim() === '' ? 'Give the workspace a name: an invitation names it.' : undefined;
  useReport('Workspace', `name "${base.name}", address app.${domain}/${base.slug}${dirty ? `; draft: name "${v.name}"` : ''}`);
  return (
    <FormSection
      title="Workspace"
      dirty={dirty}
      saving={saving}
      error={error}
      onDiscard={() => { setV(base); setError(undefined); }}
      onSave={editable && save ? async () => {
        if (nameError) return;
        setSaving(true);
        setError(undefined);
        // The values, not the promise, decide: a refusal is a sentence beside the fields, and the form keeps the edits.
        // What is saved is the name without the space around it, so that is what the field and the context then hold.
        const saved = { ...v, name: v.name.trim() };
        // A missing response cannot tell whether the save committed; keep the draft without encouraging a blind retry.
        // The offline runtime answers its own refusal with the one message; the page stays silent and keeps the text.
        let refused = false;
        const result = await save({ name: saved.name }).catch((e): ActionResult => {
          if (offlineWrite(e)) { refused = true; return { ok: false, error: '' }; }
          return { ok: false, error: 'The save could not be confirmed. Check the latest workspace before trying again.' };
        });
        setSaving(false);
        if (refused) return;
        if (!result.ok) { setError(result.error); return; }
        setV(saved);
        setBase(saved);
        toast({ tone: 'positive', title: 'Workspace saved' });
      } : undefined}
      readOnly={!editable}
    >
      {/* Every setting is one row: its name and one line on the left, its control or its value on the right. */}
      <SettingRow label={<label htmlFor={nameId}>Name</label>} description="An invitation to join names it.">
        <div className="w-80 max-w-full">
          <Input id={nameId} aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? nameErrorId : undefined} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          {nameError ? <p id={nameErrorId} role="alert" className="mt-1.5 text-xs text-critical-ink">{nameError}</p> : null}
        </div>
      </SettingRow>
      {/* The address is read and never typed here, so it is a value, whole and wrapping, and not a field that refuses input. */}
      <SettingRow label="Address" description="Set when the workspace is created, and not changed here.">
        <p className="font-mono text-xs text-pretty text-ink-2 [overflow-wrap:anywhere]">app.{domain}/{v.slug}</p>
      </SettingRow>
    </FormSection>
  );
}

function Appearance() {
  const { prefs, set } = usePreferences();
  useReport('Appearance', `on this device: theme ${prefs.theme}, ${ACCENTS.length > 1 ? `accent ${prefs.accent}, ` : ''}density ${prefs.density}`);
  return (
    <FormSection title="Appearance">
      <SettingRow label="Theme" description="System follows your device. How it looks is kept on this device only.">
        <Segmented
          label="Theme"
          value={prefs.theme}
          onChange={(theme) => set({ theme })}
          options={[
            { value: 'system', label: <><Monitor className="size-3.5" />System</> },
            { value: 'dark', label: <><Moon className="size-3.5" />Dark</> },
            { value: 'light', label: <><Sun className="size-3.5" />Light</> },
          ]}
        />
      </SettingRow>
      {ACCENTS.length > 1 ? (
        <SettingRow label="Accent" description="The colour that marks the main action, the figure the page is about, and the finding.">
          <AccentSwatches value={prefs.accent} onChange={(accent) => set({ accent: accent as typeof prefs.accent })} accents={ACCENTS} />
        </SettingRow>
      ) : null}
      <SettingRow label="Density" description="Compact fits more rows on a screen.">
        <Segmented label="Density" value={prefs.density} onChange={(density) => set({ density })} options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]} />
      </SettingRow>
    </FormSection>
  );
}

/** The Assistant section's place while the request says whether there is an assistant: the section's own height, nothing to read or press. */
function AssistantPlace() {
  return (
    <div aria-hidden className="flex flex-col gap-4">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-96 max-w-full" />
      <Skeleton className="h-9 w-full max-w-lg rounded-md" />
    </div>
  );
}

function Assistant() {
  const available = useAssistantAvailable();
  return (
    <Suspense fallback={<AssistantPlace />}>
      <AssistantSection available={available} />
    </Suspense>
  );
}

function AssistantSection({ available }: { available: Promise<boolean> }) {
  const { prefs, set } = usePreferences();
  const has = use(available);
  const switchId = useId();
  const aboutId = useId();
  useReport('Assistant', has ? `the assistant is ${prefs.assistant ? 'shown' : 'hidden'} on this device` : 'this product has no assistant');
  if (!has) return null;
  return (
    <FormSection title="Assistant">
      {/* A switch is small enough to stay at the end of its name's line on the narrowest phone. */}
      <SettingRow className="flex-nowrap" label={<label htmlFor={switchId}>Show the assistant</label>} description={<span id={aboutId}>The panel and the Ask that opens it. Your conversation stays on this device, and hiding the assistant keeps it.</span>}>
        {/* As high as the name's line, so the switch is centred on it. */}
        <span className="flex h-5 items-center">
          <Switch
            id={switchId}
            aria-describedby={aboutId}
            checked={prefs.assistant}
            onCheckedChange={(on) => { set({ assistant: on }); toast({ tone: 'neutral', title: on ? 'Assistant shown' : 'Assistant hidden' }); }}
          />
        </span>
      </SettingRow>
    </FormSection>
  );
}

function Agents() {
  useReport('Agents and MCP', 'every proposed change waits for approval (always on)');
  return (
    <FormSection title="Agents and MCP">
      <SettingRow label="Every change an assistant proposes waits for approval" description="A proposal shows what changes, before and after, and why. Nothing runs until a person approves it. An assistant reads only what you can read.">
        <p className="flex h-(--control-md) items-center gap-2 text-sm text-ink-2"><Lock className="size-3.5 shrink-0 text-ink-3" />Always on</p>
      </SettingRow>
    </FormSection>
  );
}
