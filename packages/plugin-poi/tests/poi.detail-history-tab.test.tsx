import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PoiDetailHistoryTab } from '../src/poi.detail-history-tab.js';

type HistoryProps = {
  loadHistory: (contentId: string, signal: AbortSignal) => Promise<unknown>;
  translate: (key: string) => string;
  labels: { empty: string };
};

const historyState = vi.hoisted(() => ({
  fetchHistory: vi.fn(),
  props: null as HistoryProps | null,
}));

vi.mock('@sva/plugin-sdk', () => ({
  fetchIamContentHistory: historyState.fetchHistory,
}));

vi.mock('@sva/studio-ui-react', () => ({
  StudioContentHistory: (props: HistoryProps) => {
    historyState.props = props;
    return null;
  },
}));

describe('PoiDetailHistoryTab', () => {
  beforeEach(() => {
    historyState.props = null;
    historyState.fetchHistory.mockReset().mockResolvedValue([]);
  });

  it('passes the plugin translator and loads history with the existing content type and signal', async () => {
    const pt = (key: string) => `poi.${key}`;
    render(<PoiDetailHistoryTab contentId="poi-1" pt={pt} />);

    const historyProps = historyState.props;
    if (!historyProps) throw new Error('history_props_missing');
    expect(historyProps.translate).toBe(pt);
    expect(historyProps.labels.empty).toBe('poi.history.empty.title');

    const signal = new AbortController().signal;
    await historyProps.loadHistory('poi-1', signal);
    expect(historyState.fetchHistory).toHaveBeenCalledWith('poi-1', {
      contentType: 'poi.point-of-interest',
      signal,
    });
  });
});
