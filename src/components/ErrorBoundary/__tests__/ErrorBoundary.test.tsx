// The repo's AsyncStorage Jest mock wrapper circularly imports itself
// (unanchored moduleNameMapper regex), so its default export is
// undefined in Jest. Inline in-memory mock for these tests only (same
// pattern as threadKnot.test.ts).
jest.mock('@react-native-async-storage/async-storage', () => {
  const store: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key: string) => store[key] ?? null),
      setItem: jest.fn(async (key: string, value: string) => {
        store[key] = value;
      }),
      removeItem: jest.fn(async (key: string) => {
        delete store[key];
      }),
    },
  };
});

import * as React from 'react';
import {Text} from 'react-native';
import {fireEvent, render} from '@testing-library/react-native';

import {ErrorBoundary} from '../ErrorBoundary';

let shouldThrow = true;

/** Throws while `shouldThrow` is true, then renders normally. */
const Bomb: React.FC = () => {
  if (shouldThrow) {
    throw new Error('boom');
  }
  return <Text>recovered</Text>;
};

describe('ErrorBoundary', () => {
  let consoleErrorSpy: jest.SpyInstance;

  beforeEach(() => {
    shouldThrow = true;
    // React logs the caught render error to console.error; silence it.
    consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it('renders children when nothing throws', () => {
    const {getByText} = render(
      <ErrorBoundary>
        <Text>fine</Text>
      </ErrorBoundary>,
    );
    expect(getByText('fine')).toBeTruthy();
  });

  it('catches a throwing child and renders the fallback instead of crashing', () => {
    const {getByTestId, getByText, queryByText} = render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    expect(getByTestId('error-boundary-fallback')).toBeTruthy();
    expect(getByText('Something went wrong')).toBeTruthy();
    expect(getByText(/Your chats and settings are safe/)).toBeTruthy();
    expect(getByTestId('error-boundary-retry')).toBeTruthy();
    expect(queryByText('recovered')).toBeNull();
  });

  it('retry resets the boundary so the child renders again', () => {
    const {getByTestId, getByText} = render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    );
    expect(getByText('Something went wrong')).toBeTruthy();
    shouldThrow = false;
    fireEvent.press(getByTestId('error-boundary-retry'));
    expect(getByText('recovered')).toBeTruthy();
  });
});
