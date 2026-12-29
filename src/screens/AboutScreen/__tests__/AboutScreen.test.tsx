import React from 'react';
import {readFileSync} from 'fs';
import {readFileAssets} from '@dr.pogodin/react-native-fs';
import {Alert, Linking, Platform} from 'react-native';
import {
  render as baseRender,
  fireEvent,
  act,
} from '../../../../jest/test-utils';
import {AboutScreen} from '../AboutScreen';
import {submitFeedback} from '../../../api/feedback';
import {l10n} from '../../../locales';
import {publicLegal} from '../../../config/publicLegal';
import Clipboard from '@react-native-clipboard/clipboard';
import * as startup from '../../../services/startupDiagnostic';

const render = (ui: React.ReactElement, options: any = {}) =>
  baseRender(ui, {withBottomSheetProvider: true, ...options});

jest.mock('@dr.pogodin/react-native-fs', () => ({
  ...jest.requireActual('@dr.pogodin/react-native-fs'),
  readFileAssets: jest.fn(),
}));

// Mock DeviceInfo
jest.mock('react-native-device-info', () => ({
  getVersion: jest.fn().mockReturnValue('1.0.0'),
  getBuildNumber: jest.fn().mockReturnValue('100'),
}));

// Mock Clipboard
jest.mock('@react-native-clipboard/clipboard', () => ({
  setString: jest.fn(),
}));

// Mock Linking - need to spy on the actual Linking object
const mockOpenURL = jest.fn().mockImplementation(() => Promise.resolve());
jest.spyOn(Linking, 'openURL').mockImplementation(mockOpenURL);

// Mock feedback API
jest.mock('../../../api/feedback', () => ({
  submitFeedback: jest.fn().mockResolvedValue(undefined),
}));

jest.spyOn(Alert, 'alert');

describe('AboutScreen', () => {
  const originalEndpoint = publicLegal.reporting.endpoint;
  afterEach(() => {
    publicLegal.reporting.endpoint = originalEndpoint;
  });
  beforeEach(() => {
    jest.clearAllMocks();
    publicLegal.reporting.endpoint = 'https://example.test/v1/reports';
  });

  it('keeps the title, version and useful actions without duplicate headings', () => {
    const {getByText, queryByText} = render(<AboutScreen />);
    expect(queryByText('About Task Thread')).toBeNull();
    expect(queryByText(l10n.en.about.supportProject)).toBeNull();
    expect(queryByText(l10n.en.about.tourDescription)).toBeNull();

    expect(getByText('Task Thread')).toBeTruthy();
    expect(getByText('v1.0.0')).toBeTruthy();
    expect(getByText(l10n.en.about.showIntroButton)).toBeTruthy();
    expect(getByText(l10n.en.about.githubButton)).toBeTruthy();
  });

  it('shows contact fallback when legal URLs are unconfigured in OSS builds and opens configured HTTPS links', () => {
    const {getByText} = render(<AboutScreen />);
    fireEvent.press(getByText(l10n.en.about.privacyPolicy));
    expect(Alert.alert).toHaveBeenCalledWith(
      l10n.en.about.privacyPolicy,
      'Draft — not yet published. For privacy questions, contact editor@mr.technology',
    );

    publicLegal.privacyUrl = 'https://example.test/privacy';
    publicLegal.termsUrl = 'https://example.test/terms';
    try {
      fireEvent.press(getByText(l10n.en.about.privacyPolicy));
      expect(Linking.openURL).toHaveBeenCalledWith(
        'https://example.test/privacy',
      );
      fireEvent.press(getByText(l10n.en.about.termsOfService));
      expect(Linking.openURL).toHaveBeenCalledWith(
        'https://example.test/terms',
      );
    } finally {
      publicLegal.privacyUrl = null;
      publicLegal.termsUrl = null;
    }
  });

  it('offers email instead of a nonfunctional feedback survey on standalone builds', () => {
    publicLegal.reporting.endpoint = undefined;
    const {getByText, queryByText} = render(<AboutScreen />);
    expect(queryByText(l10n.en.feedback.shareThoughtsButton)).toBeNull();
    fireEvent.press(getByText('Email support & feedback'));
    expect(Linking.openURL).toHaveBeenCalledWith('mailto:editor@mr.technology');
    expect(submitFeedback).not.toHaveBeenCalled();
  });

  it('only reads technical details on request and folds them away again', async () => {
    const current = jest
      .spyOn(startup, 'getLastStartupStage')
      .mockResolvedValue({stage: 'chat-mounted', at: 2});
    const previous = jest
      .spyOn(startup, 'getPreviousStartupStage')
      .mockResolvedValue({stage: 'entry', at: 1});
    try {
      const {getByRole, queryByText, getByText, findByTestId} = render(
        <AboutScreen />,
      );
      const button = () => getByRole('button', {name: 'Build & diagnostics'});
      expect(button().props.accessibilityState.expanded).toBe(false);
      expect(current).not.toHaveBeenCalled();
      expect(previous).not.toHaveBeenCalled();
      expect(queryByText(/llama.cpp/)).toBeNull();
      expect(queryByText('Build 100')).toBeNull();
      fireEvent.press(button());
      expect(getByText('Build 100')).toBeTruthy();
      expect(getByText(/llama.cpp/)).toBeTruthy();
      expect(
        await findByTestId('about-startup-stage-current'),
      ).toHaveTextContent('Current launch · chat-mounted');
      expect(
        await findByTestId('about-startup-stage-previous'),
      ).toHaveTextContent('Previous launch · entry');
      fireEvent.press(button());
      expect(queryByText(/llama.cpp/)).toBeNull();
      expect(button().props.accessibilityState.expanded).toBe(false);
    } finally {
      current.mockRestore();
      previous.mockRestore();
    }
  });

  it('opens the publisher website', () => {
    const {getByText} = render(<AboutScreen />);
    fireEvent.press(getByText(publicLegal.publisher));
    expect(Linking.openURL).toHaveBeenCalledWith(publicLegal.website);
  });

  it('opens a support email composer without claiming delivery', () => {
    const {getByText} = render(<AboutScreen />);
    fireEvent.press(getByText('Email support'));
    expect(Linking.openURL).toHaveBeenCalledWith('mailto:editor@mr.technology');
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('copies version to clipboard when version button is pressed', () => {
    const {getByText} = render(<AboutScreen />);

    fireEvent.press(getByText('v1.0.0'));

    expect(Clipboard.setString).toHaveBeenCalledWith('Version 1.0.0 (100)');
    expect(Alert.alert).toHaveBeenCalledWith(
      l10n.en.about.versionCopiedTitle,
      l10n.en.about.versionCopiedDescription,
    );
  });

  it('opens GitHub URL when GitHub button is pressed', () => {
    const {getByText} = render(<AboutScreen />);

    fireEvent.press(getByText(l10n.en.about.githubButton));

    expect(Linking.openURL).toHaveBeenCalledWith(
      'https://github.com/ramihollings/TaskThread',
    );
  });

  it('shows the bundled MIT license and upstream notices offline on Android', async () => {
    const originalOS = Platform.OS;
    Platform.OS = 'android';
    try {
      const read = jest.mocked(readFileAssets);
      read.mockImplementation(async path =>
        readFileSync('android/app/src/main/assets/' + path, 'utf8'),
      );
      const page = render(<AboutScreen />);
      expect(read).not.toHaveBeenCalled();
      fireEvent.press(page.getByText('MIT license & credits'));
      const text = await page.findByText(/Copyright \(c\) 2026 Mr.Technology/);
      expect(text.props.children).toBe(readFileSync('LICENSE', 'utf8'));
      fireEvent.press(page.getByText('Fonts'));
      expect(
        await page.findByText(/The Fraunces Project Authors/),
      ).toBeTruthy();
      expect(Linking.openURL).not.toHaveBeenCalled();
    } finally {
      Platform.OS = originalOS;
    }
  });

  describe.each(['android', 'ios'] as const)('on %s', os => {
    const originalOS = Platform.OS;

    beforeEach(() => {
      Platform.OS = os;
    });

    afterEach(() => {
      Platform.OS = originalOS;
    });

    it('shows no sponsorship option in the support section', () => {
      const {queryByText, getByText} = render(<AboutScreen />);

      expect(queryByText('Become a Sponsor')).toBeNull();
      expect(getByText(l10n.en.about.githubButton)).toBeTruthy();
      expect(queryByText(l10n.en.about.orBy)).toBeNull();
      expect(getByText(l10n.en.feedback.shareThoughtsButton)).toBeTruthy();
    });
  });

  it('opens feedback form when share thoughts button is pressed', async () => {
    const {getByText, findByText} = render(<AboutScreen />);

    fireEvent.press(getByText(l10n.en.feedback.shareThoughtsButton));

    expect(await findByText(l10n.en.feedback.useCase.label)).toBeTruthy();
    expect(
      await findByText(l10n.en.feedback.featureRequests.label),
    ).toBeTruthy();
    expect(
      await findByText(l10n.en.feedback.generalFeedback.label),
    ).toBeTruthy();
    expect(
      await findByText(l10n.en.feedback.usageFrequency.label),
    ).toBeTruthy();
  });

  it('submits feedback successfully', async () => {
    const {findByText, getByText, findByPlaceholderText} = render(
      <AboutScreen />,
    );

    // Open feedback form
    fireEvent.press(getByText(l10n.en.feedback.shareThoughtsButton));

    const useCaseInput = await findByPlaceholderText(
      l10n.en.feedback.useCase.placeholder,
    );
    fireEvent.changeText(useCaseInput, 'Test use case');

    const featureRequestsInput = await findByPlaceholderText(
      l10n.en.feedback.featureRequests.placeholder,
    );
    fireEvent.changeText(featureRequestsInput, 'Test feature request');

    const generalFeedbackInput = await findByPlaceholderText(
      l10n.en.feedback.generalFeedback.placeholder,
    );
    fireEvent.changeText(generalFeedbackInput, 'Test feedback');

    const dailyButton = await findByText(
      l10n.en.feedback.usageFrequency.options.daily,
    );
    fireEvent.press(dailyButton);

    // Submit form
    const submitButton = await findByText(l10n.en.feedback.submit);
    await act(async () => {
      fireEvent.press(submitButton);
    });

    expect(submitFeedback).toHaveBeenCalledWith({
      useCase: 'Test use case',
      featureRequests: 'Test feature request',
      generalFeedback: 'Test feedback',
      usageFrequency: 'daily',
    });

    expect(Alert.alert).toHaveBeenCalledWith(
      'Success',
      'Thank you for your feedback!',
    );
  });

  it('shows validation error when submitting empty feedback', async () => {
    const {getByText, findByText} = render(<AboutScreen />);

    // Open feedback form
    fireEvent.press(getByText(l10n.en.feedback.shareThoughtsButton));

    // Submit empty form
    const submitButton = await findByText(l10n.en.feedback.submit);
    await act(async () => {
      fireEvent.press(submitButton);
    });

    expect(Alert.alert).toHaveBeenCalledWith(
      l10n.en.feedback.validation.required,
    );
    expect(submitFeedback).not.toHaveBeenCalled();
  });

  it('handles feedback submission error', async () => {
    (submitFeedback as jest.Mock).mockRejectedValueOnce(new Error('API Error'));

    const {getByText, findByText, findByPlaceholderText} = render(
      <AboutScreen />,
    );

    // Open feedback form
    fireEvent.press(getByText(l10n.en.feedback.shareThoughtsButton));

    // Fill out form
    fireEvent.changeText(
      await findByPlaceholderText(l10n.en.feedback.useCase.placeholder),
      'Test use case',
    );

    // Submit form
    const submitButton = await findByText(l10n.en.feedback.submit);
    await act(async () => {
      fireEvent.press(submitButton);
    });

    expect(Alert.alert).toHaveBeenCalledWith('Error', 'API Error');
  });
});
