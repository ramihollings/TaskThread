import React from 'react';
import {fireEvent, render} from '@testing-library/react-native';
import {DownloadProgressCard} from '../DownloadProgressCard';

describe('download activity card', () => {
  it('announces bounded progress and keeps the cancel action available', () => {
    const stop = jest.fn();
    const view = render(
      <DownloadProgressCard
        modelName="My local model"
        progress={145}
        bytesLabel="Downloading"
        etaLabel="A moment left"
        onStop={stop}
        stopLabel="Stop"
      />,
    );
    expect(view.getByRole('progressbar').props.accessibilityValue).toEqual({
      min: 0,
      max: 100,
      now: 100,
    });
    fireEvent.press(view.getByTestId('download-progress-stop'));
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it('keeps invalid progress at zero instead of exposing an invalid percentage', () => {
    const view = render(
      <DownloadProgressCard
        modelName="Waiting model"
        progress={Number.NaN}
        bytesLabel="Waiting"
        etaLabel=""
      />,
    );
    expect(view.getByRole('progressbar').props.accessibilityValue.now).toBe(0);
  });
});
