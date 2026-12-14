import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import App from '../App';
import { flushWrites, getState, resetForTests } from './state/store';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@react-native-community/netinfo', () => require('@react-native-community/netinfo/jest/netinfo-mock.js'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

async function renderApp() {
  await render(<App />);
  await screen.findByText('No route yet');
}

describe('App shell (smoke)', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    resetForTests();
  });

  it('loads the sample route, delivers with undo, records a not-done reason and persists', async () => {
    await renderApp();
    await fireEvent.press(screen.getByText('Load sample route'));
    expect(screen.getByText('NEXT STOP')).toBeTruthy();
    const first = getState().route!.stops[0];
    expect(screen.getByText(first.address)).toBeTruthy();

    await fireEvent.press(screen.getByText('Delivered'));
    expect(getState().route!.stops[0].status).toBe('delivered');
    await fireEvent.press(screen.getByText('UNDO'));
    expect(getState().route!.stops[0].status).toBe('todo');

    await fireEvent.press(screen.getByText('Not done'));
    await fireEvent.press(screen.getByText('Not home'));
    expect(getState().route!.stops[0]).toMatchObject({ status: 'failed', failReason: 'Not home' });

    await act(flushWrites);
    const saved = JSON.parse((await AsyncStorage.getItem('dr.route.v1'))!);
    expect(saved.stops[0].failReason).toBe('Not home');
  });

  it('opens Google Maps navigation for the next stop', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderApp();
    await fireEvent.press(screen.getByText('Load sample route'));
    await fireEvent.press(screen.getByText('Navigate'));
    await fireEvent.press(screen.getByText('Google Maps'));
    await act(async () => undefined);
    expect(open.mock.calls[0][0]).toMatch(/^(google\.navigation:|https:\/\/www\.google\.com\/maps\/dir\/)/);
  });

  it('switches between the four tabs and opens Import', async () => {
    await renderApp();
    await fireEvent.press(screen.getByLabelText('Stats'));
    expect(screen.getAllByText('Stats').length).toBeGreaterThan(0);
    await fireEvent.press(screen.getByLabelText('Settings'));
    expect(screen.getByText('Undo time')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Stops'));
    await fireEvent.press(screen.getByLabelText('Today'));
    await fireEvent.press(screen.getByText('Import delivery list'));
    expect(screen.getByText('Paste text')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Paste delivery list'), 'Torstraße 125, 10119 Berlin 3x\nHauptstr. 5, Berlin');
    await fireEvent.press(screen.getByText('Read list'));
    expect(screen.getByText('2 stops · 4 parcels')).toBeTruthy();
  });
});
