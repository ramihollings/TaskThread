import React from 'react';
import {BackHandler, Text} from 'react-native';

import DeviceInfo from 'react-native-device-info';

import {
  render,
  fireEvent,
  act,
  cleanupAsync,
} from '../../../../jest/test-utils';
import {ModalContainmentBackground} from '../../../contexts/ModalContainmentContext';

import {UsageStats} from '../UsageStats';

describe('UsageStats Component', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(async () => {
    await cleanupAsync();
    await jest.runOnlyPendingTimersAsync();
    jest.useRealTimers();
  });

  const mockMeasure = jest.fn(callback => {
    callback(0, 0, 100, 50, 10, 20); // mock x, y, width, height, pageX, pageY
  });

  it('fetches and displays memory stats correctly', async () => {
    const totalMemory = 4 * 1000 * 1000 * 1000;
    const usedMemory = 2 * 1000 * 1000 * 1000;

    (DeviceInfo.getTotalMemory as jest.Mock).mockResolvedValue(totalMemory);
    (DeviceInfo.getUsedMemory as jest.Mock).mockResolvedValue(usedMemory);

    const {getByText, queryByText, getByTestId} = render(
      <UsageStats width={100} height={50} />,
    );

    // Tooltip should not be visible
    expect(queryByText('Memory Usage')).toBeNull();

    // Wait for memory stats to be fetched and graph to be updated
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });

    // Mock the measure function
    const touchable = getByTestId('memory-usage-touchable') as any;
    touchable._nativeTag = 'mock-tag';
    touchable.measure = mockMeasure;

    // Press the graph to display the tooltip
    fireEvent.press(touchable, {
      target: touchable,
      nativeEvent: {pageX: 10, pageY: 20},
    });

    // Check if the tooltip shows the correct values
    expect(getByText('Used: 2 GB')).toBeTruthy();
    expect(getByText('Total: 4 GB')).toBeTruthy();
    expect(getByText('Usage: 50.0%')).toBeTruthy();
  });

  it('renders the memory usage graph as an SVG', async () => {
    const totalMemory = 4 * 1000 * 1000 * 1000;
    const usedMemory = 2 * 1000 * 1000 * 1000;

    (DeviceInfo.getTotalMemory as jest.Mock).mockResolvedValue(totalMemory);
    (DeviceInfo.getUsedMemory as jest.Mock).mockResolvedValue(usedMemory);

    const {getByTestId} = render(<UsageStats width={100} height={50} />);

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });

    // Check if the SVG is rendered
    const svgElement = getByTestId('memory-usage-svg');
    expect(svgElement).toBeTruthy();
  });

  it('toggles the tooltip on press', async () => {
    const totalMemory = 4 * 1000 * 1000 * 1000;
    const usedMemory = 2 * 1000 * 1000 * 1000;

    (DeviceInfo.getTotalMemory as jest.Mock).mockResolvedValue(totalMemory);
    (DeviceInfo.getUsedMemory as jest.Mock).mockResolvedValue(usedMemory);

    const {queryByTestId, getByTestId} = render(
      <UsageStats width={100} height={50} />,
    );

    await act(async () => {
      jest.advanceTimersByTime(3000);
    });

    const touchable = getByTestId('memory-usage-touchable') as any;
    touchable._nativeTag = 'mock-tag';
    touchable.measure = mockMeasure;

    // Press the graph to display the tooltip
    fireEvent.press(touchable, {
      target: touchable,
      nativeEvent: {pageX: 10, pageY: 20},
    });

    expect(getByTestId('memory-usage-tooltip')).toBeTruthy();

    // hide the tooltip
    fireEvent.press(getByTestId('memory-usage-touchable'), {
      target: touchable,
      nativeEvent: {pageX: 10, pageY: 20},
    });

    expect(queryByTestId('memory-usage-tooltip')).toBeNull();
  });

  it('polls while mounted and releases its interval on unmount', async () => {
    const {unmount} = render(<UsageStats width={100} height={50} />);
    await act(async () => {});
    expect(DeviceInfo.getUsedMemory).toHaveBeenCalledTimes(1);

    await act(async () => {
      await jest.advanceTimersByTimeAsync(3000);
    });
    expect(DeviceInfo.getUsedMemory).toHaveBeenCalledTimes(2);

    unmount();
    await jest.advanceTimersByTimeAsync(9000);
    expect(DeviceInfo.getUsedMemory).toHaveBeenCalledTimes(2);
  });

  it('hides background and dismisses tooltip on hardware Back press', async () => {
    let backHandler: (() => boolean | null | undefined) | undefined;
    const spy = jest
      .spyOn(BackHandler, 'addEventListener')
      .mockImplementation((_event, handler) => {
        backHandler = handler;
        return {remove: jest.fn()};
      });

    const {getByTestId, queryByTestId} = render(
      <>
        <ModalContainmentBackground>
          <Text>Background</Text>
        </ModalContainmentBackground>
        <UsageStats width={100} height={50} />
      </>,
    );

    await act(async () => {});
    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('auto');

    const touchable = getByTestId('memory-usage-touchable') as any;
    touchable._nativeTag = 'mock-tag';
    touchable.measure = mockMeasure;

    fireEvent.press(touchable, {
      target: touchable,
      nativeEvent: {pageX: 10, pageY: 20},
    });

    expect(getByTestId('memory-usage-tooltip')).toBeTruthy();
    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('no-hide-descendants');

    act(() => {
      expect(backHandler?.()).toBe(true);
    });

    expect(queryByTestId('memory-usage-tooltip')).toBeNull();
    expect(
      getByTestId('modal-containment-background', {includeHiddenElements: true})
        .props.importantForAccessibility,
    ).toBe('auto');
    spy.mockRestore();
  });
});
