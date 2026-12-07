import { initialState, roundReducer } from '@groups/groupRoundReducer.js';

const round = {
  roundNumber: 1,
  status: 'draft',
  groups: [
    { id: 'g1', name: 'Group 1', memberIds: ['a', 'b'], reviewed: true },
    { id: 'g2', name: 'Group 2', memberIds: ['c'], reviewed: false },
  ],
  unplaced: [{ uid: 'd', reason: 'noOverlap' }],
  removed: [],
  lastChange: '',
};

const loaded = roundReducer(initialState, { type: 'load', round });

test('move places an unplaced student and records the last change', () => {
  const next = roundReducer(loaded, { type: 'move', uid: 'd', toGroupId: 'g2', name: 'Tom Brown' });
  expect(next.round.groups[1].memberIds).toEqual(['c', 'd']);
  expect(next.round.unplaced).toEqual([]);
  expect(next.round.lastChange).toBe('Moved Tom Brown to Group 2');
});

test('undo puts the round back the way it was', () => {
  const moved = roundReducer(loaded, { type: 'move', uid: 'a', toGroupId: 'g2', name: 'A' });
  const undone = roundReducer(moved, { type: 'undo' });
  expect(undone.round).toEqual(round);
  expect(undone.history).toHaveLength(0);
});

test('toggleReviewed marks and unmarks a group', () => {
  const marked = roundReducer(loaded, { type: 'toggleReviewed', groupId: 'g2' });
  expect(marked.round.groups[1].reviewed).toBe(true);
  expect(marked.round.lastChange).toBe('Marked Group 2 as reviewed');
});

test('remove takes a student out of this round', () => {
  const next = roundReducer(loaded, { type: 'remove', uid: 'b', name: 'B' });
  expect(next.round.groups[0].memberIds).toEqual(['a']);
  expect(next.round.removed).toEqual(['b']);
});

test('addGroup adds an empty group with the next number', () => {
  const next = roundReducer(loaded, { type: 'addGroup' });
  expect(next.round.groups[2]).toMatchObject({ id: 'g3', name: 'Group 3', memberIds: [] });
});

test('rematch keeps "asked for hours" on students who are still unplaced', () => {
  const asked = roundReducer(loaded, { type: 'askedForHours', uid: 'd', askedAt: '2026-11-14T12:00:00Z' });
  const next = roundReducer(asked, {
    type: 'rematch',
    groups: round.groups,
    unplaced: [{ uid: 'd', reason: 'noOverlap' }],
  });
  expect(next.round.unplaced[0].askedAt).toBe('2026-11-14T12:00:00Z');
});

test('undo with an empty history returns the state unchanged', () => {
  expect(loaded.history).toEqual([]);
  expect(roundReducer(loaded, { type: 'undo' })).toBe(loaded);
});

test('askedForHours on its own sets askedAt on that unplaced student only, without adding history', () => {
  const twoUnplaced = roundReducer(initialState, {
    type: 'load',
    round: { ...round, unplaced: [{ uid: 'd', reason: 'noOverlap' }, { uid: 'e', reason: 'noOverlap' }] },
  });
  const next = roundReducer(twoUnplaced, { type: 'askedForHours', uid: 'd', askedAt: '2026-11-14T12:00:00Z' });
  expect(next.round.unplaced).toEqual([
    { uid: 'd', reason: 'noOverlap', askedAt: '2026-11-14T12:00:00Z' },
    { uid: 'e', reason: 'noOverlap' },
  ]);
  expect(next.history).toEqual([]);
  expect(next.round.groups).toBe(twoUnplaced.round.groups);
});

test('an unknown action type returns the same state', () => {
  expect(roundReducer(loaded, { type: 'nonsense' })).toBe(loaded);
});

test('moving to a group that does not exist changes nothing', () => {
  expect(roundReducer(loaded, { type: 'move', uid: 'd', toGroupId: 'g99', name: 'Tom' })).toBe(loaded);
});

test('toggleReviewed on a reviewed group unmarks it', () => {
  const next = roundReducer(loaded, { type: 'toggleReviewed', groupId: 'g1' });
  expect(next.round.groups[0].reviewed).toBe(false);
  expect(next.round.lastChange).toBe('Unmarked Group 1 as reviewed');
  expect(next.history).toEqual([round]);
});

test('toggleReviewed on a group that does not exist changes nothing', () => {
  expect(roundReducer(loaded, { type: 'toggleReviewed', groupId: 'g99' })).toBe(loaded);
});

test('remove works on a round with no removed list yet and does not duplicate uids', () => {
  const { removed, ...noRemoved } = round;
  const start = roundReducer(initialState, { type: 'load', round: noRemoved });
  const once = roundReducer(start, { type: 'remove', uid: 'd', name: 'D' });
  expect(once.round.removed).toEqual(['d']);
  expect(once.round.unplaced).toEqual([]);
  expect(once.round.lastChange).toBe('Removed D from this round');
  const twice = roundReducer(once, { type: 'remove', uid: 'd', name: 'D' });
  expect(twice.round.removed).toEqual(['d']);
});

test('rematch with no round loaded yet uses the new unplaced list as is', () => {
  const next = roundReducer(initialState, { type: 'rematch', groups: [], unplaced: [{ uid: 'x', reason: 'r' }] });
  expect(next.round).toEqual({ groups: [], unplaced: [{ uid: 'x', reason: 'r' }], lastChange: 'Ran matching again' });
  expect(next.history).toEqual([null]);
});

test('rematch does not carry askedAt to a student who was never asked', () => {
  const next = roundReducer(loaded, { type: 'rematch', groups: [], unplaced: [{ uid: 'd', reason: 'x' }, { uid: 'z', reason: 'y' }] });
  expect(next.round.unplaced).toEqual([{ uid: 'd', reason: 'x' }, { uid: 'z', reason: 'y' }]);
});

test('published marks the round published and clears history so it cannot be undone', () => {
  const moved = roundReducer(loaded, { type: 'move', uid: 'd', toGroupId: 'g2', name: 'D' });
  const published = roundReducer(moved, { type: 'published' });
  expect(published.round.status).toBe('published');
  expect(published.round.lastChange).toBe('Published groups');
  expect(published.history).toEqual([]);
  expect(roundReducer(published, { type: 'undo' })).toBe(published);
});

test('history keeps only the last 50 changes', () => {
  let state = loaded;
  for (let i = 0; i < 55; i++) state = roundReducer(state, { type: 'addGroup' });
  expect(state.history).toHaveLength(50);
  expect(state.history[0].groups).toHaveLength(7);
});
