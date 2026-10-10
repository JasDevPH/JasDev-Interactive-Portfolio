import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BarRace, type Lane } from '@/components/lab/bar-race';
import { RateChart, type RateResult } from '@/components/lab/rate-chart';

describe('RateChart', () => {
  const results: RateResult[] = [
    ...Array.from({ length: 20 }, (_, i) => ({ status: 200, remaining: 19 - i })),
    ...Array.from({ length: 10 }, () => ({ status: 429, remaining: 0 })),
  ];

  it('draws one bar per request, coloured by status, with counts', () => {
    render(<RateChart results={results} limit={20} />);
    const svg = screen.getByTestId('rate-chart');
    const bars = svg.querySelectorAll('rect');
    expect(bars).toHaveLength(30);
    expect(svg.querySelectorAll('rect[data-status="200"]')).toHaveLength(20);
    expect(svg.querySelectorAll('rect[data-status="429"]')).toHaveLength(10);
    expect(screen.getByTestId('count-200')).toHaveTextContent('20');
    expect(screen.getByTestId('count-429')).toHaveTextContent('10');
  });

  it('bar height follows the remaining quota (taller = more left)', () => {
    render(<RateChart results={results} limit={20} />);
    const bars = screen.getByTestId('rate-chart').querySelectorAll('rect');
    const h = (i: number) => Number(bars[i]?.getAttribute('height'));
    expect(h(0)).toBeGreaterThan(h(10));
    expect(h(10)).toBeGreaterThan(h(19));
  });

  it('has an accessible text summary', () => {
    render(<RateChart results={results} limit={20} />);
    expect(screen.getByRole('img')).toHaveAccessibleName(
      '30 requests: 20 allowed (200), 10 rate limited (429)',
    );
  });

  it('renders an empty chart without errors', () => {
    render(<RateChart results={[]} limit={20} />);
    expect(screen.getByTestId('rate-chart').querySelectorAll('rect')).toHaveLength(0);
  });
});

describe('BarRace', () => {
  const lanes: Lane[] = [
    { id: 'gateway', label: 'Express', sublabel: 'TS', value: 4, roundTrip: 9 },
    { id: 'catalog', label: 'FastAPI', sublabel: 'Py', value: 36, roundTrip: 41 },
    { id: 'engine', label: 'Go', sublabel: 'Go', value: 0.6, roundTrip: 3 },
  ];

  it('lists every lane with its time and marks the fastest', () => {
    render(<BarRace lanes={lanes} />);
    expect(screen.getByRole('list', { name: /Polyglot race/ })).toBeInTheDocument();
    expect(screen.getByTestId('lane-engine-value')).toHaveTextContent('0.600 ms');
    expect(within(screen.getByTestId('lane-engine')).getByText('fastest')).toBeInTheDocument();
    expect(within(screen.getByTestId('lane-catalog')).queryByText('fastest')).toBeNull();
  });

  it('shows placeholders before a run and errors for failed lanes', () => {
    render(
      <BarRace
        lanes={[
          { id: 'gateway', label: 'Express', sublabel: 'TS', value: null },
          { id: 'engine', label: 'Go', sublabel: 'Go', value: null, error: 'unreachable' },
        ]}
      />,
    );
    expect(screen.getByTestId('lane-gateway-value')).toHaveTextContent('—');
    expect(screen.getByTestId('lane-engine-value')).toHaveTextContent('unreachable');
    expect(screen.queryByText('fastest')).toBeNull();
  });
});
