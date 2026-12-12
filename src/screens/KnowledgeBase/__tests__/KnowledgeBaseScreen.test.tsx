import React from 'react';
import {fireEvent, render as baseRender} from '../../../../jest/test-utils';

import {KnowledgeBaseScreen} from '../KnowledgeBaseScreen';

const render = (ui: React.ReactElement) =>
  baseRender(ui, {withSafeArea: true, withNavigation: true});

describe('KnowledgeBaseScreen', () => {
  it('lists the getting started and reference articles', () => {
    const {getByText} = render(<KnowledgeBaseScreen />);
    expect(getByText('How Task Thread works')).toBeTruthy();
    expect(getByText('Getting started with Task Thread')).toBeTruthy();
    expect(
      getByText('Threads: Pip, Codie, Mentor, Echo, and Writer'),
    ).toBeTruthy();
    expect(getByText('Models: on-device, cloud, and Auto mode')).toBeTruthy();
    expect(getByText('Privacy: what stays on your phone')).toBeTruthy();
    expect(getByText('Pro: what is free and what is Pro')).toBeTruthy();
    expect(getByText('Routines: record once, replay anytime')).toBeTruthy();
    expect(
      getByText('Spaces: trackers and planners you describe'),
    ).toBeTruthy();
    expect(
      getByText('MCP add-on: connect tools from other servers'),
    ).toBeTruthy();
    expect(
      getByText('Troubleshooting: crashes, memory, downloads, cloud replies'),
    ).toBeTruthy();
  });

  it('search filters articles by title and body text', () => {
    const {getByTestId, queryByText} = render(<KnowledgeBaseScreen />);
    fireEvent.changeText(getByTestId('kb-search'), 'startup diagnostic');
    expect(
      queryByText('Troubleshooting: crashes, memory, downloads, cloud replies'),
    ).toBeTruthy();
    expect(queryByText('Getting started with Task Thread')).toBeNull();
  });

  it('helps users find offline screenshot capture and the calendar save step', () => {
    const view = render(<KnowledgeBaseScreen />);
    fireEvent.changeText(view.getByTestId('kb-search'), 'screenshot');
    fireEvent.press(view.getByTestId('kb-article-voice-and-sharing'));
    expect(view.getByText(/Read text on device/)).toBeTruthy();
    fireEvent.changeText(view.getByTestId('kb-search'), 'Calendar');
    fireEvent.press(view.getByTestId('kb-article-projects-tasks'));
    expect(view.getByText(/set an alert and save the event/)).toBeTruthy();
  });

  it('shows an empty state when nothing matches', () => {
    const {getByTestId, getByText} = render(<KnowledgeBaseScreen />);
    fireEvent.changeText(getByTestId('kb-search'), 'zzzzqqq');
    expect(getByText('Nothing matches that')).toBeTruthy();
  });

  it('expands an article to show its body on tap', () => {
    const {getByTestId, getByText, queryByText} = render(
      <KnowledgeBaseScreen />,
    );
    expect(queryByText(/A Routine is a short macro/)).toBeNull();
    fireEvent.press(getByTestId('kb-article-routines'));
    expect(getByText(/A Routine is a short macro/)).toBeTruthy();
  });

  it('opens the requested article from the route param (tutorial link)', () => {
    const {getByText} = render(
      <KnowledgeBaseScreen route={{params: {articleId: 'threads'}}} />,
    );
    expect(getByText(/A Thread is the personality answering/)).toBeTruthy();
  });
});
