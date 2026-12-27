import { render, screen, cleanup } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import Home from '../app/(dashboard)/(home)/loading';
import Usage from '../app/(dashboard)/usage/loading';
import Customers from '../app/(dashboard)/customers/(list)/loading';
import Services from '../app/(dashboard)/services/loading';
import Keys from '../app/(dashboard)/keys/loading';
import Members from '../app/(dashboard)/members/loading';
import Tickets from '../app/(dashboard)/operations-tickets/loading';
import Releases from '../app/(dashboard)/releases/loading';
import Requests from '../app/(dashboard)/requests/(list)/loading';
import RequestDetail from '../app/(dashboard)/requests/[id]/loading';
import Settings from '../app/(dashboard)/settings/loading';
import Tests from '../app/(dashboard)/tests/loading';

import Revenue from '../app/(dashboard)/business/loading';
import Customer from '../app/(dashboard)/customers/[id]/loading';
import Now from '../app/(dashboard)/engineering/loading';

const ROUTES = { Home, Usage, Revenue, Customer, Now, Customers, Services, Keys, Members, Requests, RequestDetail, Settings, Tickets, Tests, Releases };

describe('a page headed by a sentence', () => {
  it('holds the sentence\'s block while it loads, under its name, so nothing moves when the page arrives', () => {
    for (const [name, Loading] of Object.entries({ Home, Usage, Revenue, Now, Services })) {
      render(<Loading />);
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading.textContent, name).toBe(`${name}: `);
      expect(heading.querySelector('[data-title-pending]'), name).not.toBeNull();
      cleanup();
    }
  });

  it('says the room its sentence takes, so the head is as tall as the page\'s', () => {
    for (const [name, Loading] of Object.entries({ Home, Usage, Revenue, Customer, Now, Services })) {
      const { container } = render(<Loading />);
      const pending = container.querySelector<HTMLElement>('[data-title-pending]')!;
      for (const room of ['--h', '--hp']) expect(pending.style.getPropertyValue(room), `${name} ${room}`).toMatch(/^\d+px$/);
      cleanup();
    }
  });

  it('is told apart from a page headed by its name, which draws the name at once', () => {
    render(<Customers />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Customers');
    expect(screen.getByRole('heading', { level: 1 }).querySelector('[data-title-pending]')).toBeNull();
  });
});

describe('a record on its way', () => {
  it('draws a bone where its name will stand and no word for it, the request and the customer alike', () => {
    for (const [name, Loading] of Object.entries({ RequestDetail, Customer })) {
      render(<Loading />);
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading.textContent, name).toBe('');
      expect(heading.querySelectorAll('.bone'), name).toHaveLength(1);
      cleanup();
    }
  });
});

describe('a page with a main action', () => {
  it('holds the action\'s place in its head, out of reach and unnamed, and floats none over a phone\'s bar', () => {
    for (const [name, Loading] of Object.entries({ Members, Tickets, Keys })) {
      const { container } = render(<Loading />);
      const place = container.querySelector('[data-head-tools] [data-primary-float]')!;
      expect(place.querySelectorAll('.bone'), name).toHaveLength(1);
      expect(place.textContent, name).toBe('');
      // The mark `src/styles/base.css` reads to draw no floating copy on a phone.
      expect(place.querySelector('[data-primary-slot][aria-hidden="true"][inert]'), name).not.toBeNull();
      cleanup();
    }
    const { container } = render(<Customers />);
    expect(container.querySelector('[data-primary-float]')).toBeNull();
  });
});

describe('every console route has its own loading state', () => {
  it('announces each as busy, under its own name', () => {
    const labels = new Set<string>();
    for (const [name, Loading] of Object.entries(ROUTES)) {
      render(<Loading />);
      const status = screen.getByRole('status');
      expect(status.getAttribute('aria-busy'), name).toBe('true');
      const label = status.getAttribute('aria-label') ?? '';
      expect(label, name).toMatch(/^Loading \S/);
      expect(label.toLowerCase(), name).toContain(name === 'RequestDetail' ? 'request' : name.toLowerCase());
      labels.add(label);
      expect(screen.getAllByRole('status'), `${name}: one busy region`).toHaveLength(1);
      expect(screen.queryAllByRole('heading', { level: 1 }).length, `${name}: the masthead is not drawn twice`).toBeLessThanOrEqual(1);
      cleanup();
    }
    expect(labels.size, 'each route names itself').toBe(Object.keys(ROUTES).length);
  });
});
